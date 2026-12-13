# Puts a built frontend (a folder of static files with an index.html) on the AWS host.
#   pwsh scripts/aws/deploy-web.ps1 C:\path\to\web\out
# Build it with NEXT_PUBLIC_SOLISTAIR_API_URL=https://web.3-6-128-144.sslip.io. The host serves it
# at that address as built, and at https://solistair.cv with the API origin rewritten, so each
# address calls the API on itself (scripts/aws/web-release.sh). It does not build anything:
# scripts/aws/web-watch.ps1 does the build and then calls this.
param([Parameter(Mandatory = $true)][string]$Folder, [string]$BuiltFor = 'https://web.3-6-128-144.sslip.io')
$ErrorActionPreference = 'Stop'
$src = (Resolve-Path $Folder).Path
if (-not (Test-Path (Join-Path $src 'index.html'))) { throw "No index.html in $src. Pass the build output folder (out)." }
$ip = (Get-Content "$PSScriptRoot\host.txt" -Raw).Trim()
$pem = Join-Path $env:USERPROFILE '.ssh\tab-api.pem'
$ssh = @('-i', $pem, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=8', '-o', 'LogLevel=ERROR')

$tar = Join-Path $env:TEMP "tab-web-$PID.tgz"
& "$env:SystemRoot\System32\tar.exe" -czf $tar -C $src .
if ($LASTEXITCODE -ne 0) { throw 'could not pack the folder' }
try {
  & scp @ssh $tar "ec2-user@${ip}:/tmp/web.tgz"
  if ($LASTEXITCODE -ne 0) { throw 'could not copy the build to the host' }
  & ssh @ssh "ec2-user@$ip" "bash /opt/tab/web-release.sh '$BuiltFor'"
  if ($LASTEXITCODE -ne 0) { throw 'the host could not switch to the new build; it keeps serving the previous one' }
} finally { Remove-Item $tar -Force -ErrorAction SilentlyContinue }
