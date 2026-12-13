# Keeps the site on AWS in step with GitHub: whenever web/ changes on origin/main, this builds it
# and puts it on the AWS host. It works in its own checkout (a git worktree next to the repo), so
# it never touches the folder you edit in, and it changes nothing under web/ on GitHub.
#   pwsh scripts/aws/web-watch.ps1          runs until stopped
#   pwsh scripts/aws/web-watch.ps1 -Once    one build and deploy, then exits
# A build that fails is not deployed: the site keeps serving the previous one.
param([string]$Checkout = '', [int]$EverySeconds = 20, [switch]$Once)
$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path "$PSScriptRoot\..\..").Path
if (-not $Checkout) { $Checkout = Join-Path (Split-Path $repo -Parent) 'tab-web-deploy' }
$builtFor = 'https://web.3-6-128-144.sslip.io'
function Say($m) { "$(Get-Date -Format 'HH:mm:ss') $m" }

if (-not (Test-Path $Checkout)) {
  git -C $repo fetch -q origin
  git -C $repo worktree add --detach $Checkout origin/main 2>&1 | Out-Null
  Say "made a separate checkout at $Checkout"
}
$done = ''
while ($true) {
  git -C $Checkout fetch -q origin 2>$null
  $tree = "$(git -C $Checkout rev-parse 'origin/main:web' 2>$null)".Trim()
  if ($tree -and $tree -ne $done) {
    $commit = "$(git -C $Checkout log origin/main --format='%h %an: %s' -1 -- web)"
    Say "building web/ at $commit"
    git -C $Checkout checkout -q --detach origin/main 2>&1 | Out-Null
    Push-Location (Join-Path $Checkout 'web')
    try {
      $lock = (Get-FileHash package-lock.json).Hash
      $stamp = 'node_modules\.installed-lock'
      if (-not (Test-Path $stamp) -or "$(Get-Content $stamp -Raw)".Trim() -ne $lock) {
        npm ci --no-audit --no-fund 2>&1 | Select-Object -Last 3
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
        Set-Content $stamp $lock
      }
      $env:NEXT_PUBLIC_SOLISTAIR_API_URL = $builtFor
      npm run build 2>&1 | Select-Object -Last 14
      if ($LASTEXITCODE -ne 0) { throw 'the build failed' }
      & pwsh -NoProfile -File (Join-Path $repo 'scripts\aws\deploy-web.ps1') (Join-Path (Get-Location) 'out') $builtFor
      if ($LASTEXITCODE -ne 0) { throw 'the deploy failed' }
      Say "DEPLOYED $commit"
    } catch { Say "NOT deployed ($($_.Exception.Message)); the site keeps serving the previous build" }
    finally { Pop-Location }
    $done = $tree
  }
  if ($Once) { break }
  Start-Sleep -Seconds $EverySeconds
}
