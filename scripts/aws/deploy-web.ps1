# Puts a built frontend (a folder of static files with an index.html) on the AWS host,
# where Caddy serves it at https://solistair.cv. Run from anywhere:
#   pwsh scripts/aws/deploy-web.ps1 C:\path\to\frontend\dist
# It replaces what is being served with the contents of that folder. It does not build anything.
param([Parameter(Mandatory = $true)][string]$Folder)
$ErrorActionPreference = 'Stop'
$src = (Resolve-Path $Folder).Path
if (-not (Test-Path (Join-Path $src 'index.html'))) { throw "No index.html in $src. Pass the build output folder (dist, build or out)." }
$ip = (Get-Content "$PSScriptRoot\host.txt" -Raw).Trim()
$pem = Join-Path $env:USERPROFILE '.ssh\tab-api.pem'
$ssh = @('-i', $pem, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=8', '-o', 'LogLevel=ERROR')

$tar = Join-Path $env:TEMP "tab-web-$PID.tgz"
tar -czf $tar -C $src .
if ($LASTEXITCODE -ne 0) { throw 'could not pack the folder' }
try {
  & scp @ssh $tar "ec2-user@${ip}:/tmp/web.tgz"
  & ssh @ssh "ec2-user@$ip" 'rm -rf /srv/web/new && mkdir -p /srv/web/new && tar -xzf /tmp/web.tgz -C /srv/web/new && rm -rf /srv/web/old && (mv /srv/web/site /srv/web/old 2>/dev/null || true) && mv /srv/web/new /srv/web/site && rm -rf /srv/web/old /tmp/web.tgz && ls /srv/web/site | head -n 12'
} finally { Remove-Item $tar -Force -ErrorAction SilentlyContinue }
"Served at https://solistair.cv (and https://web.3-6-128-144.sslip.io until the domain resolves)."
