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
    $out = & $Exe @Arguments 2>&1
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prev
  }
  $lines = @($out | ForEach-Object { $_.ToString() })
  return [pscustomobject]@{
    ExitCode = $code
    Lines    = $lines
    Output   = ($lines -join "`n")
  }
}

function Get-RepoContext([string]$GhExe) {
  $res = Invoke-Native -Exe $GhExe -Arguments @('repo', 'view', '--json', 'owner,name,nameWithOwner,defaultBranchRef')
  if ($res.ExitCode -ne 0) {
    throw "Failed to inspect GitHub repo (run 'gh auth login' first): $($res.Output)"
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

function Resolve-PrNumber([string]$GhExe, [int]$ExplicitNumber, [string]$Branch, [string]$BaseBranch) {
  if ($ExplicitNumber -gt 0) { return $ExplicitNumber }
  $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'list', '--state', 'open', '--head', $Branch, '--base', $BaseBranch, '--json', 'number', '--limit', '1')
  if ($res.ExitCode -ne 0) {
    throw "Failed to query open PRs for branch '$Branch': $($res.Output)"
  }
  $items = $res.Output | ConvertFrom-Json
  if ($items -and $items.Count -gt 0) {
    return [int]$items[0].number
  }
  return 0
}

function Get-UnresolvedReviewThreads([string]$GhExe, [string]$Owner, [string]$RepoName, [int]$Number) {
  $query = @'
query($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      reviewThreads(first: 100) {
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
  $res = Invoke-Native -Exe $GhExe -Arguments @('api', 'graphql', '-f', "query=$query", '-F', "owner=$Owner", '-F', "repo=$RepoName", '-F', "number=$Number")
  if ($res.ExitCode -ne 0) {
    throw "Failed to query review threads for PR #$Number`: $($res.Output)"
  }
  $data = $res.Output | ConvertFrom-Json
  $nodes = $data.data.repository.pullRequest.reviewThreads.nodes
  $result = New-Object System.Collections.Generic.List[object]
  foreach ($t in $nodes) {
    if (-not $t.isResolved -and -not $t.isOutdated) {
      $comments = @()
      foreach ($c in $t.comments.nodes) {
        $comments += [pscustomobject]@{
          author    = if ($c.author) { $c.author.login } else { 'unknown' }
          body      = $c.body
          createdAt = $c.createdAt
          url       = $c.url
        }
      }
      $result.Add([pscustomobject]@{
        id       = $t.id
        path     = $t.path
        line     = $t.line
        comments = $comments
      })
    }
  }
  return $result
}

function Set-PrLabelSafe([string]$GhExe, [int]$Number, [string[]]$AddLabels, [string[]]$RemoveLabels) {
  foreach ($lbl in $AddLabels) {
    $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'edit', "$Number", '--add-label', $lbl)
    if ($res.ExitCode -ne 0) {
      Write-Warning "Could not add label '$lbl' to PR #$Number (run scripts/setup-github-autopilot.ps1 to create labels)."
    }
  }
  foreach ($lbl in $RemoveLabels) {
    Invoke-Native -Exe $GhExe -Arguments @('pr', 'edit', "$Number", '--remove-label', $lbl) | Out-Null
  }
}

function Post-PrComment([string]$GhExe, [int]$Number, [string]$InlineBody, [string]$PathBody) {
  if ($PathBody) {
    if (-not (Test-Path $PathBody)) { throw "CommentFile not found: $PathBody" }
    $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'comment', "$Number", '--body-file', $PathBody)
    if ($res.ExitCode -ne 0) { throw "Failed to post comment from file '$PathBody' to PR #$Number`: $($res.Output)" }
    return
  }
  if ($InlineBody) {
    $tmp = [System.IO.Path]::GetTempFileName()
    try {
      [System.IO.File]::WriteAllText($tmp, $InlineBody, (New-Object System.Text.UTF8Encoding($false)))
      $res = Invoke-Native -Exe $GhExe -Arguments @('pr', 'comment', "$Number", '--body-file', $tmp)
      if ($res.ExitCode -ne 0) { throw "Failed to post comment to PR #$Number`: $($res.Output)" }
    } finally {
      if (Test-Path $tmp) { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
    }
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
    if ($dirtyRes.Output.Trim()) {
      throw "Working tree has uncommitted changes. Commit your changes before running 'ensure-pr'."
    }

    Write-Host "Pushing branch '$branch' to origin..." -ForegroundColor Cyan
    $pushRes = Invoke-Native -Exe 'git' -Arguments @('push', '-u', 'origin', $branch)
    if ($pushRes.ExitCode -ne 0) { throw "git push failed for branch '$branch': $($pushRes.Output)" }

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
        throw "gh pr create failed: $($createRes.Output)"
      }
      $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber 0 -Branch $branch -BaseBranch $baseBranch
    } else {
      Write-Host "Reusing existing open PR #$num." -ForegroundColor Cyan
    }

    if (-not $Draft -and $num -gt 0) {
      Set-PrLabelSafe -GhExe $gh -Number $num -AddLabels @('automerge') -RemoveLabels @()
    }

    $prRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,url,title,state,isDraft,headRefName,headRefOid,labels')
    if ($prRes.ExitCode -ne 0) { throw "Failed to view PR #$num`: $($prRes.Output)" }
    if ($Json) {
      Write-Output $prRes.Output
    } else {
      $prObj = $prRes.Output | ConvertFrom-Json
      Write-Host "PR #$($prObj.number): $($prObj.url)" -ForegroundColor Green
      Write-Host "Title : $($prObj.title)"
      Write-Host "Head  : $($prObj.headRefName) ($($prObj.headRefOid.Substring(0, 7)))"
      Write-Host "Labels: $((($prObj.labels | ForEach-Object { $_.name }) -join ', '))"
    }
  }

  'status' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      throw "No open PR found for branch '$branch' targeting '$baseBranch'."
    }
    $prRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,url,title,state,isDraft,mergeable,mergeStateStatus,headRefName,headRefOid,labels,statusCheckRollup')
    if ($prRes.ExitCode -ne 0) { throw "Failed to view PR #$num`: $($prRes.Output)" }
    $prObj = $prRes.Output | ConvertFrom-Json
    $threads = Get-UnresolvedReviewThreads -GhExe $gh -Owner $owner -RepoName $repoName -Number $num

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
      labels            = @($prObj.labels | ForEach-Object { $_.name })
      unresolvedThreads = $threads.Count
      checks            = @($prObj.statusCheckRollup | ForEach-Object {
        [pscustomobject]@{
          name       = $_.name
          status     = $_.status
          conclusion = $_.conclusion
        }
      })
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
    if ($prRes.ExitCode -ne 0) { throw "Failed to view PR #$num`: $($prRes.Output)" }
    $prObj = $prRes.Output | ConvertFrom-Json
    $threads = Get-UnresolvedReviewThreads -GhExe $gh -Owner $owner -RepoName $repoName -Number $num

    $failedChecks = New-Object System.Collections.Generic.List[object]
    foreach ($chk in $prObj.statusCheckRollup) {
      if ($chk.conclusion -in @('FAILURE', 'TIMED_OUT', 'ACTION_REQUIRED')) {
        $logExcerpt = ''
        if ($chk.detailsUrl -and ($chk.detailsUrl -match '/actions/runs/(\d+)')) {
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

    $actionableReviews = @()
    foreach ($r in $prObj.reviews) {
      if ($r.state -eq 'CHANGES_REQUESTED' -or ($r.body -and $r.body.Trim().Length -gt 0)) {
        $actionableReviews += [pscustomobject]@{
          author      = if ($r.author) { $r.author.login } else { 'unknown' }
          state       = $r.state
          submittedAt = $r.submittedAt
          body        = $r.body
        }
      }
    }

    $recentComments = @()
    $allComments = @($prObj.comments)
    $startIdx = [Math]::Max(0, $allComments.Count - 10)
    for ($i = $startIdx; $i -lt $allComments.Count; $i++) {
      $c = $allComments[$i]
      $recentComments += [pscustomobject]@{
        author    = if ($c.author) { $c.author.login } else { 'unknown' }
        createdAt = $c.createdAt
        body      = $c.body
      }
    }

    $payload = [pscustomobject]@{
      number            = $prObj.number
      url               = $prObj.url
      headSha           = $prObj.headRefOid
      labels            = @($prObj.labels | ForEach-Object { $_.name })
      unresolvedThreads = @($threads)
      failedChecks      = @($failedChecks)
      reviews           = $actionableReviews
      recentComments    = $recentComments
    }

    if ($Json) {
      Write-Output ($payload | ConvertTo-Json -Depth 8)
    } else {
      Write-Host "=== PR #$($payload.number) Feedback Summary ===" -ForegroundColor Cyan
      Write-Host "URL    : $($payload.url)"
      Write-Host "Labels : $($payload.labels -join ', ')"
      Write-Host "`n--- Unresolved Review Threads ($($payload.unresolvedThreads.Count)) ---" -ForegroundColor Yellow
      foreach ($t in $payload.unresolvedThreads) {
        Write-Host "Thread $($t.id) [$($t.path):$($t.line)]"
        foreach ($c in $t.comments) {
          Write-Host "  @$($c.author): $($c.body)"
        }
      }
      Write-Host "`n--- Failed CI Checks ($($payload.failedChecks.Count)) ---" -ForegroundColor Red
      foreach ($f in $payload.failedChecks) {
        Write-Host "Check: $($f.name) ($($f.conclusion)) $($f.detailsUrl)"
        if ($f.logExcerpt) { Write-Host $f.logExcerpt }
      }
      Write-Host "`n--- Recent PR Comments ($($payload.recentComments.Count)) ---" -ForegroundColor Cyan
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
      foreach ($t in $threads) { $idsToResolve.Add($t.id) }
    } else {
      foreach ($id in $ThreadIds) {
        if ($id) { $idsToResolve.Add($id) }
      }
    }

    if ($idsToResolve.Count -eq 0) {
      Write-Host "No review threads to resolve on PR #$num." -ForegroundColor Green
      break
    }

    $mutation = 'mutation($id: ID!) { resolveReviewThread(input: { threadId: $id }) { thread { id isResolved } } }'
    foreach ($tid in $idsToResolve) {
      $res = Invoke-Native -Exe $gh -Arguments @('api', 'graphql', '-f', "query=$mutation", '-F', "id=$tid")
      if ($res.ExitCode -ne 0) {
        throw "Failed to resolve thread '$tid': $($res.Output)"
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
    Set-PrLabelSafe -GhExe $gh -Number $num -AddLabels @('changes-requested') -RemoveLabels @('ai-reviewed')
    Write-Host "Marked PR #$num as changes-requested." -ForegroundColor Yellow
  }

  'mark-reviewed' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      throw "No open PR found for branch '$branch' targeting '$baseBranch'."
    }
    $threads = Get-UnresolvedReviewThreads -GhExe $gh -Owner $owner -RepoName $repoName -Number $num
    if ($threads.Count -gt 0) {
      throw "Cannot mark PR #$num as ai-reviewed while $($threads.Count) review thread(s) remain unresolved."
    }

    $body = if ($Comment) { $Comment } else { "<!-- review-verdict: APPROVED -->`nIndependent review passed with 0 unresolved blockers. Ready for auto-merge once CI checks are green." }
    Post-PrComment -GhExe $gh -Number $num -InlineBody $body -PathBody $CommentFile
    Set-PrLabelSafe -GhExe $gh -Number $num -AddLabels @('ai-reviewed', 'automerge') -RemoveLabels @('changes-requested')
    Write-Host "Marked PR #$num as ai-reviewed + automerge." -ForegroundColor Green
  }

  'merge' {
    $num = Resolve-PrNumber -GhExe $gh -ExplicitNumber $PrNumber -Branch $branch -BaseBranch $baseBranch
    if ($num -eq 0) {
      throw "No open PR found for branch '$branch' targeting '$baseBranch'."
    }

    $prRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'number,state,isDraft,labels,headRefName,headRefOid')
    if ($prRes.ExitCode -ne 0) { throw "Failed to view PR #$num`: $($prRes.Output)" }
    $prObj = $prRes.Output | ConvertFrom-Json
    if ($prObj.state -ne 'OPEN') {
      Write-Host "PR #$num is already $($prObj.state)." -ForegroundColor Green
      break
    }
    if ($prObj.isDraft) {
      throw "PR #$num is a draft. Mark ready for review first ('gh pr ready $num')."
    }

    $labelNames = @($prObj.labels | ForEach-Object { $_.name })
    if ($labelNames -contains 'do-not-merge') {
      throw "PR #$num has label 'do-not-merge'. Refusing to merge."
    }
    if ($labelNames -contains 'changes-requested') {
      throw "PR #$num has label 'changes-requested'. Fix feedback and re-review first."
    }
    if ($labelNames -notcontains 'ai-reviewed') {
      throw "PR #$num is missing 'ai-reviewed' label. Run independent review and '-Action mark-reviewed' first."
    }

    $threads = Get-UnresolvedReviewThreads -GhExe $gh -Owner $owner -RepoName $repoName -Number $num
    if ($threads.Count -gt 0) {
      throw "PR #$num still has $($threads.Count) unresolved review thread(s)."
    }

    if ($Watch) {
      Write-Host "Waiting for CI checks on PR #$num..." -ForegroundColor Cyan
      $watchRes = Invoke-Native -Exe $gh -Arguments @('pr', 'checks', "$num", '--watch')
      if ($watchRes.Output) { Write-Host $watchRes.Output }
      if ($watchRes.ExitCode -ne 0) {
        throw "CI checks failed on PR #$num. Run '-Action feedback' to inspect failed logs and push a fix."
      }
    }

    # Re-check PR state in case .github/workflows/auto-merge.yaml already merged it while watching.
    $postWatchRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'state', '--jq', '.state')
    if ($postWatchRes.Output.Trim() -eq 'MERGED') {
      Write-Host "PR #$num was already merged automatically by GitHub Actions." -ForegroundColor Green
    } else {
      Write-Host "Enabling auto-merge or squash-merging PR #$num..." -ForegroundColor Cyan
      $autoRes = Invoke-Native -Exe $gh -Arguments @('pr', 'merge', "$num", '--auto', '--squash', '--delete-branch')
      if ($autoRes.ExitCode -ne 0) {
        Write-Host "Native auto-merge unavailable ($($autoRes.Output)); attempting direct squash-merge..." -ForegroundColor Yellow
        if (-not $Watch) {
          $watch2Res = Invoke-Native -Exe $gh -Arguments @('pr', 'checks', "$num", '--watch')
          if ($watch2Res.Output) { Write-Host $watch2Res.Output }
          if ($watch2Res.ExitCode -ne 0) {
            throw "CI checks failed on PR #$num; refusing to merge."
          }
        }
        $latestRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'state', '--jq', '.state')
        if ($latestRes.Output.Trim() -ne 'MERGED') {
          $mergeRes = Invoke-Native -Exe $gh -Arguments @('pr', 'merge', "$num", '--squash', '--delete-branch')
          if ($mergeRes.ExitCode -ne 0) { throw "Failed to squash-merge PR #$num`: $($mergeRes.Output)" }
        }
      }
      Write-Host "PR #$num merged (or queued for auto-merge) into '$baseBranch'." -ForegroundColor Green
    }

    if ($SyncMaster) {
      $finalRes = Invoke-Native -Exe $gh -Arguments @('pr', 'view', "$num", '--json', 'state', '--jq', '.state')
      if ($finalRes.Output.Trim() -eq 'MERGED') {
        $oldBranch = $prObj.headRefName
        Write-Host "Syncing local '$baseBranch'..." -ForegroundColor Cyan
        $coRes = Invoke-Native -Exe 'git' -Arguments @('checkout', $baseBranch)
        if ($coRes.ExitCode -ne 0) { throw "Failed to checkout '$baseBranch': $($coRes.Output)" }
        $pullRes = Invoke-Native -Exe 'git' -Arguments @('pull', '--ff-only', 'origin', $baseBranch)
        if ($pullRes.ExitCode -ne 0) { throw "Failed to fast-forward '$baseBranch': $($pullRes.Output)" }
        if ($oldBranch -and $oldBranch -ne $baseBranch) {
          Invoke-Native -Exe 'git' -Arguments @('branch', '-d', $oldBranch) | Out-Null
        }
        Write-Host "Local '$baseBranch' is up to date." -ForegroundColor Green
      } else {
        Write-Host "PR #$num is queued for auto-merge (not merged yet); skipping local '$baseBranch' sync." -ForegroundColor Yellow
      }
    }
  }
}
