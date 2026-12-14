<#
.SYNOPSIS
  One-time idempotent GitHub repository configuration for Geo Time Capsule PR Autopilot.

.DESCRIPTION
  Configures repository merge settings, GitHub Actions PR permissions, automation labels,
  and (when supported by repo visibility/plan) the master Branch Ruleset requiring
  'mobile' and 'backend' checks from .github/workflows/checks.yaml.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/setup-github-autopilot.ps1
#>
[CmdletBinding()]
param(
  [string]$DefaultBranch = ''
)

$ErrorActionPreference = 'Stop'

function Resolve-GhExe {
  $cmd = Get-Command gh -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $fallback = Join-Path $env:ProgramFiles 'GitHub CLI\gh.exe'
  if (Test-Path $fallback) { return $fallback }
  throw "GitHub CLI ('gh') is not installed. Install it first: winget install --id GitHub.cli, then run: gh auth login"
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

function Invoke-GhApiJson {
  param(
    [string]$GhExe,
    [string]$Method,
    [string]$Endpoint,
    [object]$Payload
  )
  $tmp = [System.IO.Path]::GetTempFileName()
  try {
    $json = $Payload | ConvertTo-Json -Depth 10 -Compress
    [System.IO.File]::WriteAllText($tmp, $json, (New-Object System.Text.UTF8Encoding($false)))
    return Invoke-Native -Exe $GhExe -Arguments @(
      'api', '--method', $Method,
      '-H', 'Accept: application/vnd.github+json',
      '-H', 'X-GitHub-Api-Version: 2022-11-28',
      $Endpoint, '--input', $tmp
    )
  } finally {
    if (Test-Path $tmp) { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
  }
}

$gh = Resolve-GhExe
Write-Host "Using gh: $gh" -ForegroundColor Cyan

$authRes = Invoke-Native -Exe $gh -Arguments @('auth', 'status')
if ($authRes.ExitCode -ne 0) {
  throw "GitHub CLI is not authenticated. Run 'gh auth login' first."
}

$repoRes = Invoke-Native -Exe $gh -Arguments @('repo', 'view', '--json', 'nameWithOwner,defaultBranchRef,isPrivate')
if ($repoRes.ExitCode -ne 0) {
  throw "Unable to inspect GitHub repository from current folder: $($repoRes.CombinedOutput)"
}
$repoInfo = $repoRes.Output | ConvertFrom-Json
$repoFull = $repoInfo.nameWithOwner
$branch = if ($DefaultBranch) { $DefaultBranch } else { $repoInfo.defaultBranchRef.name }
$isPrivate = [bool]$repoInfo.isPrivate

Write-Host "Repository: $repoFull (default branch: $branch, private: $isPrivate)" -ForegroundColor Cyan

$summary = New-Object System.Collections.Generic.List[object]

# 1. Core merge settings (supported on all plans)
$res = Invoke-GhApiJson -GhExe $gh -Method 'PATCH' -Endpoint "/repos/$repoFull" -Payload @{
  allow_squash_merge     = $true
  delete_branch_on_merge = $true
}
if ($res.ExitCode -eq 0) {
  $summary.Add([pscustomobject]@{ Setting = 'Squash merge + auto-delete head branch'; Status = 'OK'; Notes = 'Enabled' })
} else {
  $summary.Add([pscustomobject]@{ Setting = 'Squash merge + auto-delete head branch'; Status = 'FAIL'; Notes = $res.CombinedOutput })
}

# 2. Native auto-merge (requires Public repo or GitHub Pro/Team on Private repo)
$resAuto = Invoke-GhApiJson -GhExe $gh -Method 'PATCH' -Endpoint "/repos/$repoFull" -Payload @{
  allow_auto_merge = $true
}
if ($resAuto.ExitCode -eq 0) {
  $summary.Add([pscustomobject]@{ Setting = 'Native GitHub Auto-Merge'; Status = 'OK'; Notes = 'Enabled' })
} else {
  $summary.Add([pscustomobject]@{
    Setting = 'Native GitHub Auto-Merge'
    Status  = 'FALLBACK'
    Notes   = 'Not available on Free private repo; .github/workflows/auto-merge.yaml handles auto-merge automatically.'
  })
}

# 3. Allow GitHub Actions to create/approve PRs (needed by auto-pr.yaml)
$resWf = Invoke-GhApiJson -GhExe $gh -Method 'PUT' -Endpoint "/repos/$repoFull/actions/permissions/workflow" -Payload @{
  default_workflow_permissions     = 'read'
  can_approve_pull_request_reviews = $true
}
if ($resWf.ExitCode -eq 0) {
  $summary.Add([pscustomobject]@{ Setting = 'Actions PR creation permission'; Status = 'OK'; Notes = 'default=read, can_create_pr=true' })
} else {
  $summary.Add([pscustomobject]@{ Setting = 'Actions PR creation permission'; Status = 'FAIL'; Notes = $resWf.CombinedOutput })
}

# 4. Automation labels
$labels = @(
  @{ Name = 'automerge';         Color = '0E8A16'; Description = 'Auto squash-merge into master once CI and review gates pass' },
  @{ Name = 'ai-reviewed';       Color = '1D76DB'; Description = 'Independent review completed with 0 unresolved blockers' },
  @{ Name = 'changes-requested'; Color = 'D93F0B'; Description = 'Review requested fixes before merge' },
  @{ Name = 'do-not-merge';      Color = 'B60205'; Description = 'Manual pause switch; prevents auto-merge' }
)

$labelErrors = New-Object System.Collections.Generic.List[string]
foreach ($lbl in $labels) {
  $lblRes = Invoke-Native -Exe $gh -Arguments @(
    'label', 'create', $lbl.Name,
    '--repo', $repoFull,
    '--color', $lbl.Color,
    '--description', $lbl.Description,
    '--force'
  )
  if ($lblRes.ExitCode -ne 0) {
    $labelErrors.Add("$($lbl.Name): $($lblRes.CombinedOutput)")
  }
}
if ($labelErrors.Count -eq 0) {
  $summary.Add([pscustomobject]@{ Setting = 'Automation labels (4)'; Status = 'OK'; Notes = 'automerge, ai-reviewed, changes-requested, do-not-merge' })
} else {
  $summary.Add([pscustomobject]@{ Setting = 'Automation labels (4)'; Status = 'FAIL'; Notes = ($labelErrors -join '; ') })
}

# 5. Master Branch Ruleset (requires Public repo or GitHub Pro/Team on Private repo)
$rulesetName = "Protect $branch (PR Autopilot)"
$existingRulesetsRes = Invoke-Native -Exe $gh -Arguments @(
  'api',
  '-H', 'Accept: application/vnd.github+json',
  '-H', 'X-GitHub-Api-Version: 2022-11-28',
  "/repos/$repoFull/rulesets"
)
if ($existingRulesetsRes.ExitCode -ne 0) {
  $summary.Add([pscustomobject]@{
    Setting = "Branch Ruleset ($branch)"
    Status  = 'FALLBACK'
    Notes   = 'Rulesets require Public repo or GitHub Pro; .github/workflows/auto-merge.yaml enforces mobile + backend + ai-reviewed gates.'
  })
} else {
  $existingRulesets = @()
  if ($existingRulesetsRes.Output.Trim()) {
    $parsedRulesets = $existingRulesetsRes.Output | ConvertFrom-Json
    if ($null -ne $parsedRulesets) { $existingRulesets = @($parsedRulesets) }
  }
  $match = $null
  foreach ($rs in $existingRulesets) {
    if ($rs.name -eq $rulesetName) { $match = $rs; break }
  }

  $rulesetPayload = @{
    name        = $rulesetName
    target      = 'branch'
    enforcement = 'active'
    conditions  = @{
      ref_name = @{
        include = @("refs/heads/$branch")
        exclude = @()
      }
    }
    rules       = @(
      @{
        type       = 'pull_request'
        parameters = @{
          dismiss_stale_reviews_on_push     = $true
          require_code_owner_review         = $false
          require_last_push_approval        = $false
          required_approving_review_count   = 0
          required_review_thread_resolution = $true
        }
      },
      @{
        type       = 'required_status_checks'
        parameters = @{
          strict_required_status_checks_policy = $true
          do_not_enforce_on_create             = $false
          required_status_checks               = @(
            @{ context = 'mobile' },
            @{ context = 'backend' }
          )
        }
      }
    )
  }

  if ($match) {
    $resRs = Invoke-GhApiJson -GhExe $gh -Method 'PUT' -Endpoint "/repos/$repoFull/rulesets/$($match.id)" -Payload $rulesetPayload
  } else {
    $resRs = Invoke-GhApiJson -GhExe $gh -Method 'POST' -Endpoint "/repos/$repoFull/rulesets" -Payload $rulesetPayload
  }

  if ($resRs.ExitCode -eq 0) {
    $actionWord = if ($match) { 'Updated' } else { 'Created' }
    $summary.Add([pscustomobject]@{ Setting = "Branch Ruleset ($branch)"; Status = 'OK'; Notes = "$actionWord (PR required, thread resolution, checks: mobile + backend)" })
  } elseif ($resRs.CombinedOutput -match 'HTTP 403|Upgrade to GitHub Pro') {
    $summary.Add([pscustomobject]@{
      Setting = "Branch Ruleset ($branch)"
      Status  = 'FALLBACK'
      Notes   = 'Rulesets require Public repo or GitHub Pro; .github/workflows/auto-merge.yaml enforces mobile + backend + ai-reviewed gates.'
    })
  } else {
    $summary.Add([pscustomobject]@{ Setting = "Branch Ruleset ($branch)"; Status = 'FAIL'; Notes = $resRs.CombinedOutput })
  }
}

Write-Host "`nSetup Summary" -ForegroundColor Cyan
$summary | Format-Table -AutoSize -Wrap | Out-String | Write-Host

if ($summary.Status -contains 'FAIL') {
  exit 1
}
Write-Host "GitHub PR Autopilot setup complete." -ForegroundColor Green
exit 0
