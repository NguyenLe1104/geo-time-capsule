<#
.SYNOPSIS
  Verification gate for Geo Time Capsule. Run from anywhere inside the repo.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1
  powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Scope backend -Smoke
#>
param(
  [ValidateSet('all', 'backend', 'mobile')]
  [string]$Scope = 'all',
  [switch]$Smoke,   # end-to-end smoke test against the running Compose stack
  [switch]$Export   # also run the Expo Android export that CI runs (slow)
)

$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
$backend = Join-Path $repo 'backend'
$results = New-Object System.Collections.Generic.List[object]

function Invoke-Step([string]$Name, [scriptblock]$Action) {
  Write-Host "`n==> $Name" -ForegroundColor Cyan
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $global:LASTEXITCODE = 0
  $ok = $true
  try {
    & $Action
    if ($LASTEXITCODE -ne 0) { $ok = $false }
  } catch {
    Write-Host $_ -ForegroundColor Red
    $ok = $false
  }
  $results.Add([pscustomobject]@{ Step = $Name; Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Seconds = [math]::Round($watch.Elapsed.TotalSeconds, 1) })
}

# Go: use the local toolchain when it satisfies go.mod, otherwise a golang container.
$goWanted = ((Select-String -Path (Join-Path $backend 'go.mod') -Pattern '^go\s+(\S+)').Matches[0].Groups[1].Value)
$goLocal = $null
if (Get-Command go -ErrorAction SilentlyContinue) {
  $env:GOTOOLCHAIN = 'local'
  $goLocal = (& go env GOVERSION 2>$null) -replace '^go', ''
}
$useLocalGo = $goLocal -and ([version]($goLocal -replace '[^\d.].*$', '') -ge [version]($goWanted -replace '[^\d.].*$', ''))
$goImage = 'golang:' + ($goWanted -replace '^(\d+\.\d+).*$', '$1')
$lintImage = 'golangci/golangci-lint:v2.15.0'
$useLocalLint = $false
if ($useLocalGo -and (Get-Command golangci-lint -ErrorAction SilentlyContinue)) {
  $lintVer = (& golangci-lint --version 2>$null) -join ' '
  if ($lintVer -match 'version 2\.') { $useLocalLint = $true }
}

function Invoke-Go([string]$Command) {
  if ($useLocalGo) {
    Push-Location $backend
    try { & cmd /c $Command } finally { Pop-Location }
  } else {
    & docker run --rm -v "${backend}:/src" -w /src -v geo-capsule-gomod:/go/pkg/mod -v geo-capsule-gocache:/root/.cache/go-build $goImage sh -c $Command
  }
}

function Invoke-GolangciLint {
  if ($useLocalLint) {
    Push-Location $backend
    try { & golangci-lint run ./... } finally { Pop-Location }
  } else {
    & docker run --rm -v "${backend}:/src" -w /src -v geo-capsule-gomod:/go/pkg/mod -v geo-capsule-gocache:/root/.cache/go-build -v geo-capsule-lintcache:/root/.cache/golangci-lint $lintImage golangci-lint run ./...
  }
}

Write-Host "Repo: $repo"
Write-Host ("Go: " + $(if ($useLocalGo) { "local $goLocal" } else { "container $goImage (local: $goLocal, need $goWanted)" }))
Write-Host ("golangci-lint: " + $(if ($useLocalLint) { "local v2" } else { "container $lintImage" }))

if ($Scope -in 'all', 'backend') {
  Invoke-Step 'gofmt' {
    $out = Invoke-Go 'gofmt -l .'
    if ($out) { Write-Host "Files need gofmt:`n$($out -join "`n")" -ForegroundColor Red; $global:LASTEXITCODE = 1 }
  }
  Invoke-Step 'dependency rule (internal/capsule has no adapter imports)' {
    $deps = Invoke-Go 'go list -deps ./internal/capsule'
    if ($LASTEXITCODE -ne 0) { return }
    $bad = $deps | Where-Object { $_ -match '^(net/http|github\.com/(jackc|redis|aws|hibiken|twmb|coreos)/.*|geotimecapsule/internal/(store|transport|worker))$' }
    if ($bad) { Write-Host "Forbidden imports in internal/capsule:`n$($bad -join "`n")" -ForegroundColor Red; $global:LASTEXITCODE = 1 }
    else { Write-Host 'OK' }
  }
  Invoke-Step 'go vet' { Invoke-Go 'go vet ./...' }
  Invoke-Step 'golangci-lint' { Invoke-GolangciLint }
  Invoke-Step 'go test -race' { Invoke-Go 'go test -race -count=1 ./...' }
}

if ($Scope -in 'all', 'mobile') {
  Push-Location $repo
  try {
    Invoke-Step 'tsc --noEmit' { & npx.cmd tsc --noEmit }
    Invoke-Step 'expo lint' { & npx.cmd expo lint }
    if ($Export) {
      Invoke-Step 'expo export android' { & npx.cmd expo export --platform android --output-dir .expo/ci-export }
    }
  } finally { Pop-Location }
}

if ($Smoke) {
  Invoke-Step 'smoke (Compose stack)' {
    $api = if ($env:CAPSULE_SMOKE_API) { $env:CAPSULE_SMOKE_API.TrimEnd('/') } else { 'http://127.0.0.1:18080' }
    try { Invoke-WebRequest "$api/readyz" -UseBasicParsing -TimeoutSec 5 | Out-Null }
    catch { Write-Host 'API is not ready. Run: docker compose up -d --wait' -ForegroundColor Red; $global:LASTEXITCODE = 1; return }
    Push-Location $repo
    try { & node scripts/smoke.mjs } finally { Pop-Location }
  }
}

Write-Host "`nSummary" -ForegroundColor Cyan
$results | Format-Table -AutoSize | Out-String | Write-Host
if ($results.Result -contains 'FAIL') { exit 1 }
exit 0
