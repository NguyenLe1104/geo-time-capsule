<#
.SYNOPSIS
  GitHub PR Autopilot helper for Geo Time Capsule (Antigravity / Codex / Human).

.DESCRIPTION
  Wraps GitHub CLI ('gh') for the autonomous branch -> PR -> review feedback -> fix ->
  re-push -> squash-merge lifecycle without requiring manual browser actions.

.EXAMPLES
  powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action ensure-pr
  powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action feedback -Json
  powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action resolve-threads -AllThreads
  powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action mark-reviewed -Comment "Independent review passed."
  powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action merge -Watch -SyncMaster
#>
[CmdletBinding()]
param(
  [ValidateSet('status', 'ensure-pr', 'feedback', 'resolve-threads', 'mark-reviewed', 'request-changes', 'merge')]
  [string]$Action = 'status',
  [int]$PrNumber = 0,
  [string]$Base = 'master',
  [string]$Title = '',
  [string]$BodyFile = '',
  [string]$Comment = '',
  [string]$CommentFile = '',
  [string[]]$ThreadIds = @(),
  [switch]$AllThreads,
  [switch]$Watch,
  [switch]$Draft,
  [switch]$SyncMaster,
  [switch]$Json
)

$ErrorActionPreference = 'Stop'

function Resolve-GhExe {
  $cmd = Get-Command gh -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $fallback = Join-Path $env:ProgramFiles 'GitHub CLI\gh.exe'
  if (Test-Path $fallback) { return $fallback }
  throw "GitHub CLI ('gh') is not installed. Run: winget install --id GitHub.cli, then: gh auth login"
}

function Invoke-Native {
  param(
    [string]$Exe,
    [string[]]$Arguments
  )
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $raw = & $Exe @Arguments 2>&1
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prev
  }
  $stdout = New-Object System.Collections.Generic.List[string]
  $stderr = New-Object System.Collections.Generic.List[string]
  if ($null -ne $raw) {
    foreach ($item in @($raw)) {
      if ($null -eq $item) { continue }
      if ($item -is [System.Management.Automation.ErrorRecord]) {
        $stderr.Add($item.ToString())
      } else {
        $stdout.Add($item.ToString())
      }
    }
  }
  $combined = New-Object System.Collections.Generic.List[string]
  foreach ($s in $stdout) { $combined.Add($s) }
  foreach ($e in $stderr) { $combined.Add($e) }
  return [pscustomobject]@{
    ExitCode       = $code
    Lines          = $stdout.ToArray()
    Output         = ($stdout.ToArray() -join "`n")
    StdErr         = ($stderr.ToArray() -join "`n")
    CombinedOutput = ($combined.ToArray() -join "`n")
  }
}

function Get-RepoContext([string]$GhExe) {
  $res = Invoke-Native -Exe $GhExe -Arguments @('repo', 'view', '--json', 'owner,name,nameWithOwner,defaultBranchRef')
  if ($res.ExitCode -ne 0) {
    throw "Failed to inspect GitHub repo (run 'gh auth login' first): $($res.CombinedOutput)"
  }
  return ($res.Output | ConvertFrom-Json)
}

function Get-CurrentBranch {
  $res = Invoke-Native -Exe 'git' -Arguments @('rev-parse', '--abbrev-ref', 'HEAD')
  $branch = $res.Output.Trim()
  if ($res.ExitCode -ne 0 -or -not $branch -or $branch -eq 'HEAD') {
    throw "Detached HEAD or not inside a git repository."
  }
  return $branch
}

function Resolve-PrNumber([string]$GhExe, [int]$ExplicitNumber, [string]$Branch, [string]$BaseBranch, [string]$State = 'open') {
  if ($ExplicitNumber -gt 0) { return $ExplicitNumber }
  $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'list', '--state', $State, '--head', $Branch, '--base', $BaseBranch, '--json', 'number', '--limit', '1')
  if ($res.ExitCode -ne 0) {
    throw "Failed to query $State PRs for branch '$Branch': $($res.CombinedOutput)"
  }
  if (-not $res.Output.Trim()) { return 0 }
  $parsed = $res.Output | ConvertFrom-Json
  $items = @()
  if ($null -ne $parsed) { $items = @($parsed) }
  if ($items.Count -gt 0 -and $null -ne $items[0]) {
    return [int]$items[0].number
  }
  return 0
}

function Get-LabelNames([object]$PrObj) {
  $names = New-Object System.Collections.Generic.List[string]
  if ($null -ne $PrObj -and $null -ne $PrObj.labels) {
    foreach ($l in @($PrObj.labels)) {
      if ($null -ne $l -and $l.name) { $names.Add([string]$l.name) }
    }
  }
  return ,$names.ToArray()
}

function Get-BlockingReviewers([string]$GhExe, [string]$Owner, [string]$RepoName, [int]$Number) {
  $res = Invoke-Native -Exe $GhExe -Arguments @(
    'api', '--paginate', '--slurp',
    "-H", "Accept: application/vnd.github+json",
    "/repos/$Owner/$RepoName/pulls/$Number/reviews?per_page=100"
  )
  if ($res.ExitCode -ne 0) {
    throw "Failed to query reviews for PR #$Number`: $($res.CombinedOutput)"
  }
  $latestByUser = @{}
  if ($res.Output.Trim()) {
    $parsed = $res.Output | ConvertFrom-Json
    if ($null -ne $parsed) {
      foreach ($page in $parsed) {
        if ($null -eq $page) { continue }
        foreach ($review in $page) {
          if ($null -eq $review) { continue }
          if ($review.state -in @('APPROVED', 'CHANGES_REQUESTED', 'DISMISSED')) {
            $login = if ($review.user -and $review.user.login) { [string]$review.user.login } else { 'unknown' }
            $latestByUser[$login] = [string]$review.state
          }
        }
      }
    }
  }
  $blocking = New-Object System.Collections.Generic.List[string]
  foreach ($kv in $latestByUser.GetEnumerator()) {
    if ($kv.Value -eq 'CHANGES_REQUESTED') { $blocking.Add($kv.Key) }
  }
  return ,$blocking.ToArray()
}

function Get-UnresolvedReviewThreads([string]$GhExe, [string]$Owner, [string]$RepoName, [int]$Number) {
  $query = @'
query($owner: String!, $repo: String!, $number: Int!, $cursor: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      reviewThreads(first: 100, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          isResolved
          isOutdated
          path
          line
          comments(first: 20) {
            nodes {
              author { login }
              body
              createdAt
              url
            }
          }
        }
      }
    }
  }
}
'@
  $result = New-Object System.Collections.Generic.List[object]
  $cursor = ''
  $hasNextPage = $true

  while ($hasNextPage) {
    $gqlArgs = @('api', 'graphql', '-f', "query=$query", '-f', "owner=$Owner", '-f', "repo=$RepoName", '-F', "number=$Number")
    if ($cursor) {
      $gqlArgs += @('-f', "cursor=$cursor")
    }
    $res = Invoke-Native -Exe $GhExe -Arguments $gqlArgs
    if ($res.ExitCode -ne 0) {
      throw "Failed to query review threads for PR #$Number`: $($res.CombinedOutput)"
    }
    $data = $res.Output | ConvertFrom-Json
    $conn = $null
    if ($data -and $data.data -and $data.data.repository -and $data.data.repository.pullRequest) {
      $conn = $data.data.repository.pullRequest.reviewThreads
    }
    if ($null -eq $conn) { break }

    if ($null -ne $conn.nodes) {
      foreach ($t in @($conn.nodes)) {
        if ($null -eq $t) { continue }
        # Treat ALL unresolved threads (including outdated ones) as blocking, matching GitHub rulesets.
        if (-not $t.isResolved) {
          $comments = @()
          if ($t.comments -and $null -ne $t.comments.nodes) {
            foreach ($c in @($t.comments.nodes)) {
              if ($null -eq $c) { continue }
              $comments += [pscustomobject]@{
                author    = if ($c.author -and $c.author.login) { $c.author.login } else { 'unknown' }
                body      = $c.body
                createdAt = $c.createdAt
                url       = $c.url
              }
            }
          }
          $result.Add([pscustomobject]@{
            id         = $t.id
            path       = $t.path
            line       = $t.line
            isOutdated = [bool]$t.isOutdated
            comments   = $comments
          })
        }
      }
    }

    $hasNextPage = [bool]($conn.pageInfo -and $conn.pageInfo.hasNextPage)
    $cursor = if ($conn.pageInfo -and $conn.pageInfo.endCursor) { [string]$conn.pageInfo.endCursor } else { '' }
    if ($hasNextPage -and -not $cursor) { break }
  }

  return ,$result.ToArray()
}

function Set-PrLabelsStrict([string]$GhExe, [int]$Number, [string[]]$AddLabels, [string[]]$RemoveLabels) {
  foreach ($lbl in $AddLabels) {
    if (-not $lbl) { continue }
    $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'edit', "$Number", '--add-label', $lbl)
    if ($res.ExitCode -ne 0) {
      throw "Failed to add required label '$lbl' to PR #$Number (run scripts/setup-github-autopilot.ps1 first): $($res.CombinedOutput)"
    }
  }
  foreach ($lbl in $RemoveLabels) {
    if (-not $lbl) { continue }
    $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'edit', "$Number", '--remove-label', $lbl)
    if ($res.ExitCode -ne 0) {
      if ($res.CombinedOutput -match 'not found|404|does not have label') {
        continue
      }
      throw "Failed to remove label '$lbl' from PR #$Number`: $($res.CombinedOutput)"
    }
  }
}

function Post-PrComment([string]$GhExe, [int]$Number, [string]$InlineBody, [string]$PathBody) {
  if ($PathBody) {
    if (-not (Test-Path $PathBody)) { throw "CommentFile not found: $PathBody" }
    $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'comment', "$Number", '--body-file', $PathBody)
    if ($res.ExitCode -ne 0) { throw "Failed to post comment from file '$PathBody' to PR #$Number`: $($res.CombinedOutput)" }
    return
  }
  if ($InlineBody) {
    $tmp = [System.IO.Path]::GetTempFileName()
    try {
      [System.IO.File]::WriteAllText($tmp, $InlineBody, (New-Object System.Text.UTF8Encoding($false)))
      $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'comment', "$Number", '--body-file', $tmp)
      if ($res.ExitCode -ne 0) { throw "Failed to post comment to PR #$Number`: $($res.CombinedOutput)" }
    } finally {
      if (Test-Path $tmp) { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
    }
  }
}

function Sync-LocalBaseBranch([string]$BaseBranch, [string]$MergedHeadBranch) {
  Write-Host "Syncing local '$BaseBranch'..." -ForegroundColor Cyan
  $coRes = Invoke-Native -Exe 'git' -Arguments @('checkout', $BaseBranch)
  if ($coRes.ExitCode -ne 0) { throw "Failed to checkout '$BaseBranch': $($coRes.CombinedOutput)" }
  $pullRes = Invoke-Native -Exe 'git' -Arguments @('pull', '--ff-only', 'origin', $BaseBranch)
  if ($pullRes.ExitCode -ne 0) { throw "Failed to fast-forward '$BaseBranch': $($pullRes.CombinedOutput)" }
  if ($MergedHeadBranch -and $MergedHeadBranch -ne $BaseBranch) {
    Invoke-Native -Exe 'git' -Arguments @('branch', '-d', $MergedHeadBranch) | Out-Null
  }
  Write-Host "Local '$BaseBranch' is up to date." -ForegroundColor Green
}

function Assert-PrMergeGates([string]$GhExe, [string]$Owner, [string]$RepoName, [object]$PrObj) {
  $num = [int]$PrObj.number
  if ($PrObj.isDraft) {
    throw "PR #$num is a draft. Mark ready for review first ('gh pr ready $num')."
  }
  $labelNames = Get-LabelNames -PrObj $PrObj
  if ($labelNames -contains 'do-not-merge') {
    throw "PR #$num has label 'do-not-merge'. Refusing to merge."
  }
  if ($labelNames -contains 'changes-requested') {
    throw "PR #$num has label 'changes-requested'. Fix feedback and re-review first."
  }
  if ($labelNames -notcontains 'ai-reviewed') {
    throw "PR #$num is missing 'ai-reviewed' label. Run independent review and '-Action mark-reviewed' first."
  }
  $blockingReviewers = Get-BlockingReviewers -GhExe $GhExe -Owner $Owner -RepoName $RepoName -Number $num
  if (@($blockingReviewers).Count -gt 0) {
    throw "PR #$num has CHANGES_REQUESTED reviews from: $(@($blockingReviewers) -join ', ')."
  }
  $threads = Get-UnresolvedReviewThreads -GhExe $GhExe -Owner $Owner -RepoName $RepoName -Number $num
  if (@($threads).Count -gt 0) {
    throw "PR #$num still has $(@($threads).Count) unresolved review thread(s)."
  }
}

$gh = Resolve-GhExe
$repoCtx = Get-RepoContext -GhExe $gh
$owner = $repoCtx.owner.login
$repoName = $repoCtx.name
$baseBranch = if ($Base) { $Base } else { $repoCtx.defaultBranchRef.name }
$branch = Get-CurrentBranch

switch ($Action) {
  'ensure-pr' {
    if ($branch -eq $baseBranch -or $branch -eq 'main' -or $branch -eq 'master') {
      throw "Refusing to create PR from protected base branch '$branch'. Create a feature branch first."
    }
    $dirtyRes = Invoke-Native -Exe 'git' -Arguments @('status', '--porcelain')
    if ($dirtyRes.ExitCode -ne 0) { throw "git status failed: $($dirtyRes.CombinedOutput)" }
    if ($dirtyRes.Output.Trim()) {
      throw "Working tree has uncommitted changes. Commit your changes before running 'ensure-pr'."
    }

    Write-Host "Pushing branch '$branch' to origin..." -ForegroundColor Cyan
    $pushRes = Invoke-Native -Exe 'git' -Arguments @('push', '-u', 'origin', $branch)
    if ($pushRes.ExitCode -ne 0) { throw "git push failed for branch '$branch': $($pushRes.CombinedOutput)" }

    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      Write-Host "Creating Pull Request '$branch' -> '$baseBranch'..." -ForegroundColor Cyan
      $createArgs = @('pr', 'create', '--base', $baseBranch, '--head', $branch)
      if ($Title) {
        $createArgs += @('--title', $Title)
      }
      if ($BodyFile) {
        if (-not (Test-Path $BodyFile)) { throw "BodyFile not found: $BodyFile" }
        $createArgs += @('--body-file', $BodyFile)
      } elseif (-not $Title) {
        $createArgs += '--fill'
      } else {
        $createArgs += @('--body', "Automated PR from ``$branch`` into ``$baseBranch``.")
      }
      if ($Draft) {
        $createArgs += '--draft'
      }
      $createRes = Invoke-Native -Exe $gh -Arguments $createArgs
      if ($createRes.ExitCode -ne 0) {
        # Handle race when .github/workflows/auto-pr.yaml opened the PR seconds after git push.
        $racedNum = Resolve-PrNumber -GhExe $gh -ExplicitNumber 0 -Branch $branch -BaseBranch $baseBranch
        if ($racedNum -gt 0) {
          Write-Host "PR #$racedNum was opened concurrently by Auto PR workflow; reusing it." -ForegroundColor Cyan
          $num = $racedNum
        } else {
          throw "gh pr create failed: $($createRes.CombinedOutput)"
        }
      } else {
        $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber 0 -Branch $branch -BaseBranch $baseBranch
      }
    } else {
      Write-Host "Reusing existing open PR #$num." -ForegroundColor Cyan
    }

    if (-not $Draft -and $num -gt 0) {
      Set-PrLabelsStrict -GhExe $gh -Number $num -AddLabels @('automerge') -RemoveLabels @()
    }

    $prRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,url,title,state,isDraft,headRefName,headRefOid,labels')
    if ($prRes.ExitCode -ne 0) { throw "Failed to view PR #$num`: $($prRes.CombinedOutput)" }
    if ($Json) {
      Write-Output $prRes.Output
    } else {
      $prObj = $prRes.Output | ConvertFrom-Json
      $lblNames = Get-LabelNames -PrObj $prObj
      Write-Host "PR #$($prObj.number): $($prObj.url)" -ForegroundColor Green
      Write-Host "Title : $($prObj.title)"
      Write-Host "Head  : $($prObj.headRefName) ($($prObj.headRefOid.Substring(0, 7)))"
      Write-Host "Labels: $(@($lblNames) -join ', ')"
    }
  }

  'status' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      throw "No open PR found for branch '$branch' targeting '$baseBranch'."
    }
    $prRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,url,title,state,isDraft,mergeable,mergeStateStatus,headRefName,headRefOid,labels,statusCheckRollup')
    if ($prRes.ExitCode -ne 0) { throw "Failed to view PR #$num`: $($prRes.CombinedOutput)" }
    $prObj = $prRes.Output | ConvertFrom-Json
    $threads = Get-UnresolvedReviewThreads -GhExe $gh -Owner $owner -RepoName $repoName -Number $num
    $lblNames = Get-LabelNames -PrObj $prObj

    $checksList = New-Object System.Collections.Generic.List[object]
    if ($null -ne $prObj.statusCheckRollup) {
      foreach ($chk in @($prObj.statusCheckRollup)) {
        if ($null -eq $chk) { continue }
        $checksList.Add([pscustomobject]@{
          name       = $chk.name
          status     = $chk.status
          conclusion = $chk.conclusion
        })
      }
    }

    $result = [pscustomobject]@{
      number            = $prObj.number
      url               = $prObj.url
      title             = $prObj.title
      state             = $prObj.state
      isDraft           = $prObj.isDraft
      mergeable         = $prObj.mergeable
      mergeStateStatus  = $prObj.mergeStateStatus
      headRefName       = $prObj.headRefName
      headSha           = $prObj.headRefOid
      labels            = $lblNames
      unresolvedThreads = $threads.Length
      checks            = $checksList.ToArray()
    }

    if ($Json) {
      Write-Output ($result | ConvertTo-Json -Depth 6)
    } else {
      Write-Host "PR #$($result.number) [$($result.state)] $($result.url)" -ForegroundColor Cyan
      Write-Host "Title             : $($result.title)"
      Write-Host "Mergeable         : $($result.mergeable) ($($result.mergeStateStatus))"
      Write-Host "Labels            : $($result.labels -join ', ')"
      Write-Host "Unresolved threads: $($result.unresolvedThreads)"
      Write-Host "Checks:"
      foreach ($chk in $result.checks) {
        Write-Host "  - $($chk.name): $($chk.status) / $($chk.conclusion)"
      }
    }
  }

  'feedback' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      throw "No open PR found for branch '$branch' targeting '$baseBranch'."
    }

    $prRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,url,headRefOid,labels,reviews,comments,statusCheckRollup')
    if ($prRes.ExitCode -ne 0) { throw "Failed to view PR #$num`: $($prRes.CombinedOutput)" }
    $prObj = $prRes.Output | ConvertFrom-Json
    $threads = Get-UnresolvedReviewThreads -GhExe $gh -Owner $owner -RepoName $repoName -Number $num
    $lblNames = Get-LabelNames -PrObj $prObj

    $failedChecks = New-Object System.Collections.Generic.List[object]
    if ($null -ne $prObj.statusCheckRollup) {
      foreach ($chk in @($prObj.statusCheckRollup)) {
        if ($null -eq $chk) { continue }
        if ($chk.conclusion -in @('FAILURE', 'TIMED_OUT', 'ACTION_REQUIRED')) {
          $logExcerpt = ''
          if ($chk.detailsUrl -and ($chk.detailsUrl -match '/actions/runs/(\d+)/job/(\d+)')) {
            $runId = $Matches[1]
            $jobId = $Matches[2]
            $logRes = Invoke-Native -Exe $gh -Arguments @('run', 'view', $runId, '--job', $jobId, '--log-failed')
            if ($logRes.ExitCode -eq 0) {
              $lines = $logRes.Lines
              if ($lines.Count -gt 120) {
                $lines = $lines[($lines.Count - 120)..($lines.Count - 1)]
              }
              $logExcerpt = ($lines -join "`n")
            }
          } elseif ($chk.detailsUrl -and ($chk.detailsUrl -match '/actions/runs/(\d+)')) {
            $runId = $Matches[1]
            $logRes = Invoke-Native -Exe $gh -Arguments @('run', 'view', $runId, '--log-failed')
            if ($logRes.ExitCode -eq 0) {
              $lines = $logRes.Lines
              if ($lines.Count -gt 120) {
                $lines = $lines[($lines.Count - 120)..($lines.Count - 1)]
              }
              $logExcerpt = ($lines -join "`n")
            }
          }
          $failedChecks.Add([pscustomobject]@{
            name       = $chk.name
            conclusion = $chk.conclusion
            detailsUrl = $chk.detailsUrl
            logExcerpt = $logExcerpt
          })
        }
      }
    }

    $actionableReviews = @()
    if ($null -ne $prObj.reviews) {
      foreach ($r in @($prObj.reviews)) {
        if ($null -eq $r) { continue }
        if ($r.state -eq 'CHANGES_REQUESTED' -or ($r.body -and $r.body.Trim().Length -gt 0)) {
          $actionableReviews += [pscustomobject]@{
            author      = if ($r.author -and $r.author.login) { $r.author.login } else { 'unknown' }
            state       = $r.state
            submittedAt = $r.submittedAt
            body        = $r.body
          }
        }
      }
    }

    $recentComments = @()
    if ($null -ne $prObj.comments) {
      $allComments = @($prObj.comments)
      $startIdx = [Math]::Max(0, $allComments.Count - 10)
      for ($i = $startIdx; $i -lt $allComments.Count; $i++) {
        $c = $allComments[$i]
        if ($null -eq $c) { continue }
        $recentComments += [pscustomobject]@{
          author    = if ($c.author -and $c.author.login) { $c.author.login } else { 'unknown' }
          createdAt = $c.createdAt
          body      = $c.body
        }
      }
    }

    $payload = [pscustomobject]@{
      number            = $prObj.number
      url               = $prObj.url
      headSha           = $prObj.headRefOid
      labels            = $lblNames
      unresolvedThreads = $threads
      failedChecks      = $failedChecks.ToArray()
      reviews           = $actionableReviews
      recentComments    = $recentComments
    }

    if ($Json) {
      Write-Output ($payload | ConvertTo-Json -Depth 8)
    } else {
      Write-Host "=== PR #$($payload.number) Feedback Summary ===" -ForegroundColor Cyan
      Write-Host "URL    : $($payload.url)"
      Write-Host "Labels : $($payload.labels -join ', ')"
      Write-Host "`n--- Unresolved Review Threads ($(@($payload.unresolvedThreads).Count)) ---" -ForegroundColor Yellow
      foreach ($t in $payload.unresolvedThreads) {
        $outdatedTag = if ($t.isOutdated) { ' [outdated]' } else { '' }
        Write-Host "Thread $($t.id) [$($t.path):$($t.line)]$outdatedTag"
        foreach ($c in $t.comments) {
          Write-Host "  @$($c.author): $($c.body)"
        }
      }
      Write-Host "`n--- Failed CI Checks ($(@($payload.failedChecks).Count)) ---" -ForegroundColor Red
      foreach ($f in $payload.failedChecks) {
        Write-Host "Check: $($f.name) ($($f.conclusion)) $($f.detailsUrl)"
        if ($f.logExcerpt) { Write-Host $f.logExcerpt }
      }
      Write-Host "`n--- Recent PR Comments ($(@($payload.recentComments).Count)) ---" -ForegroundColor Cyan
      foreach ($c in $payload.recentComments) {
        Write-Host "@$($c.author) ($($c.createdAt)):"
        Write-Host $c.body
        Write-Host ""
      }
    }
  }

  'resolve-threads' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      throw "No open PR found for branch '$branch' targeting '$baseBranch'."
    }

    $idsToResolve = New-Object System.Collections.Generic.List[string]
    if ($AllThreads) {
      $threads = Get-UnresolvedReviewThreads -GhExe $gh -Owner $owner -RepoName $repoName -Number $num
      foreach ($t in @($threads)) { $idsToResolve.Add([string]$t.id) }
    } else {
      foreach ($rawId in $ThreadIds) {
        if (-not $rawId) { continue }
        # Split comma-separated IDs so PowerShell '-File ... -ThreadIds id1,id2' works cleanly.
        foreach ($piece in ($rawId -split ',')) {
          $trimmed = $piece.Trim()
          if ($trimmed) { $idsToResolve.Add($trimmed) }
        }
      }
    }

    if ($idsToResolve.Count -eq 0) {
      Write-Host "No review threads to resolve on PR #$num." -ForegroundColor Green
      break
    }

    $mutation = 'mutation($id: ID!) { resolveReviewThread(input: { threadId: $id }) { thread { id isResolved } } }'
    foreach ($tid in $idsToResolve) {
      $res = Invoke-Native -Exe $gh -Arguments @('api', 'graphql', '-f', "query=$mutation", '-f', "id=$tid")
      if ($res.ExitCode -ne 0) {
        throw "Failed to resolve thread '$tid': $($res.CombinedOutput)"
      }
      Write-Host "Resolved thread $tid" -ForegroundColor Green
    }
  }

  'request-changes' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      throw "No open PR found for branch '$branch' targeting '$baseBranch'."
    }
    $body = if ($Comment) { $Comment } else { "<!-- review-verdict: CHANGES_REQUESTED -->`nReview found blocking issues that must be fixed before merge." }
    Post-PrComment -GhExe $gh -Number $num -InlineBody $body -PathBody $CommentFile
    Set-PrLabelsStrict -GhExe $gh -Number $num -AddLabels @('changes-requested') -RemoveLabels @('ai-reviewed')
    Write-Host "Marked PR #$num as changes-requested." -ForegroundColor Yellow
  }

  'mark-reviewed' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      throw "No open PR found for branch '$branch' targeting '$baseBranch'."
    }
    $threads = Get-UnresolvedReviewThreads -GhExe $gh -Owner $owner -RepoName $repoName -Number $num
    if (@($threads).Count -gt 0) {
      throw "Cannot mark PR #$num as ai-reviewed while $(@($threads).Count) review thread(s) remain unresolved."
    }

    $body = if ($Comment) { $Comment } else { "<!-- review-verdict: APPROVED -->`nIndependent review passed with 0 unresolved blockers. Ready for auto-merge once CI checks are green." }
    Post-PrComment -GhExe $gh -Number $num -InlineBody $body -PathBody $CommentFile
    Set-PrLabelsStrict -GhExe $gh -Number $num -AddLabels @('ai-reviewed', 'automerge') -RemoveLabels @('changes-requested')
    Write-Host "Marked PR #$num as ai-reviewed + automerge." -ForegroundColor Green
  }

  'merge' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch -State 'open'
    if ($num -eq 0) {
      # Handle happy path where auto-merge.yaml already merged the PR immediately after mark-reviewed.
      $mergedNum = Resolve-PrNumber -GhExe $gh -ExplicitNumber 0 -Branch $branch -BaseBranch $baseBranch -State 'merged'
      if ($mergedNum -gt 0) {
        Write-Host "PR #$mergedNum for branch '$branch' was already merged automatically into '$baseBranch'." -ForegroundColor Green
        if ($SyncMaster) {
          Sync-LocalBaseBranch -BaseBranch $baseBranch -MergedHeadBranch $branch
        }
        break
      }
      throw "No open or merged PR found for branch '$branch' targeting '$baseBranch'."
    }

    $prRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,state,isDraft,labels,headRefName,headRefOid')
    if ($prRes.ExitCode -ne 0) { throw "Failed to view PR #$num`: $($prRes.CombinedOutput)" }
    $prObj = $prRes.Output | ConvertFrom-Json
    $mergedHeadBranch = [string]$prObj.headRefName

    if ($prObj.state -eq 'MERGED') {
      Write-Host "PR #$num is already MERGED." -ForegroundColor Green
      if ($SyncMaster) {
        Sync-LocalBaseBranch -BaseBranch $baseBranch -MergedHeadBranch $mergedHeadBranch
      }
      break
    }
    if ($prObj.state -ne 'OPEN') {
      throw "PR #$num is in state '$($prObj.state)', not OPEN."
    }

    $verifiedSha = [string]$prObj.headRefOid
    Assert-PrMergeGates -GhExe $gh -Owner $owner -RepoName $repoName -PrObj $prObj

    if ($Watch) {
      Write-Host "Waiting for CI checks on PR #$num..." -ForegroundColor Cyan
      $watchRes = Invoke-Native -Exe $gh -Arguments @('pr', 'checks', "$num", '--watch')
      if ($watchRes.Output) { Write-Host $watchRes.Output }
      if ($watchRes.ExitCode -ne 0) {
        throw "CI checks failed on PR #$num. Run '-Action feedback' to inspect failed logs and push a fix."
      }
    }

    # Re-fetch and re-verify gates after watching to prevent TOCTOU merges.
    $postWatchRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,state,isDraft,labels,headRefName,headRefOid')
    if ($postWatchRes.ExitCode -ne 0) { throw "Failed to re-inspect PR #$num`: $($postWatchRes.CombinedOutput)" }
    $postPr = $postWatchRes.Output | ConvertFrom-Json

    if ($postPr.state -eq 'MERGED') {
      Write-Host "PR #$num was already merged automatically by GitHub Actions." -ForegroundColor Green
    } else {
      if ($postPr.headRefOid -ne $verifiedSha) {
        throw "PR #$num head commit changed during merge check ($verifiedSha -> $($postPr.headRefOid)); re-run review before merging."
      }
      Assert-PrMergeGates -GhExe $gh -Owner $owner -RepoName $repoName -PrObj $postPr

      Write-Host "Enabling auto-merge or squash-merging PR #$num (@ $($verifiedSha.Substring(0, 7)))..." -ForegroundColor Cyan
      $autoRes = Invoke-Native -Exe $gh -Arguments @('pr', 'merge', "$num", '--auto', '--squash', '--delete-branch', '--match-head-commit', $verifiedSha)
      if ($autoRes.ExitCode -ne 0) {
        Write-Host "Native auto-merge unavailable ($($autoRes.CombinedOutput)); attempting direct squash-merge..." -ForegroundColor Yellow
        if (-not $Watch) {
          $watch2Res = Invoke-Native -Exe $gh -Arguments @('pr', 'checks', "$num", '--watch')
          if ($watch2Res.Output) { Write-Host $watch2Res.Output }
          if ($watch2Res.ExitCode -ne 0) {
            throw "CI checks failed on PR #$num; refusing to merge."
          }
        }
        $latestRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,state,isDraft,labels,headRefName,headRefOid')
        if ($latestRes.ExitCode -ne 0) { throw "Failed to re-inspect PR #$num`: $($latestRes.CombinedOutput)" }
        $latestPr = $latestRes.Output | ConvertFrom-Json
        if ($latestPr.state -ne 'MERGED') {
          if ($latestPr.headRefOid -ne $verifiedSha) {
            throw "PR #$num head commit changed before direct merge; aborting."
          }
          Assert-PrMergeGates -GhExe $gh -Owner $owner -RepoName $repoName -PrObj $latestPr
          $mergeRes = Invoke-Native -Exe $gh -Arguments @('pr', 'merge', "$num", '--squash', '--delete-branch', '--match-head-commit', $verifiedSha)
          if ($mergeRes.ExitCode -ne 0) { throw "Failed to squash-merge PR #$num`: $($mergeRes.CombinedOutput)" }
        }
      }
      Write-Host "PR #$num merged (or queued for auto-merge) into '$baseBranch'." -ForegroundColor Green
    }

    if ($SyncMaster) {
      $finalRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'state')
      $finalState = if ($finalRes.ExitCode -eq 0 -and $finalRes.Output.Trim()) { ($finalRes.Output | ConvertFrom-Json).state } else { '' }
      if ($finalState -eq 'MERGED') {
        Sync-LocalBaseBranch -BaseBranch $baseBranch -MergedHeadBranch $mergedHeadBranch
      } else {
        Write-Host "PR #$num is queued for auto-merge (not merged yet); skipping local '$baseBranch' sync." -ForegroundColor Yellow
      }
    }
  }
}
