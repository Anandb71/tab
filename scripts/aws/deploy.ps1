# Builds the API into one file and puts it on the AWS host, together with the two scripts the
# host runs itself (dns-watch.sh, web-release.sh). Run from anywhere:
#   pwsh scripts/aws/deploy.ps1
# The host address is in scripts/aws/host.txt; the SSH key is ~/.ssh/tab-api.pem.
# Secrets travel only inside the SSH copy of .env and are never printed.
$ErrorActionPreference = 'Stop'
$ip = (Get-Content "$PSScriptRoot\host.txt" -Raw).Trim()
$pem = Join-Path $env:USERPROFILE '.ssh\tab-api.pem'
$ssh = @('-i', $pem, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=8', '-o', 'LogLevel=ERROR')
$root = Resolve-Path "$PSScriptRoot\..\.."

Push-Location $root
try {
  npx --no-install esbuild src/dev.ts --bundle --platform=node --format=esm --target=node22 --outfile=dist/server.mjs --log-level=warning "--banner:js=import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);"
  if ($LASTEXITCODE -ne 0) { throw 'bundle failed' }

  # The server's .env: the local one plus the two non-secret ids the host needs.
  $lines = @(Get-Content .env | Where-Object { $_ -match '^\s*[A-Za-z_]' -and $_ -notmatch '^\s*(STRIPE_ACCOUNT_ID|TAB_CATALOG|PORT)\s*=' })
  $lines += 'STRIPE_ACCOUNT_ID=acct_1TvmxuSPssUg5KMW'
  $catalog = (npx tsx scripts/catalog.ts | Select-Object -Last 1)
  if ($catalog -match '^\{.*"meter"') { $lines += "TAB_CATALOG='$catalog'" }
  $tmp = Join-Path $env:TEMP "tab-env-$PID"
  [IO.File]::WriteAllText($tmp, (($lines -join "`n") + "`n"))
  try {
    & scp @ssh dist/server.mjs "ec2-user@${ip}:/opt/tab/server.mjs"
    if ($LASTEXITCODE -ne 0) { throw 'could not copy the app to the host' }
    & scp @ssh $tmp "ec2-user@${ip}:/opt/tab/.env"
    & scp @ssh scripts/aws/dns-watch.sh scripts/aws/web-release.sh "ec2-user@${ip}:/tmp/"
  } finally { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
  # Host scripts are replaced only when they changed; a changed dns-watch.sh restarts its unit,
  # which rewrites Caddy's configuration and reloads it without dropping connections.
  & ssh @ssh "ec2-user@$ip" 'chmod 600 /opt/tab/.env; for f in dns-watch.sh web-release.sh; do sed -i "s/\r$//" /tmp/$f; if ! cmp -s /tmp/$f /opt/tab/$f; then sudo install -m 755 /tmp/$f /opt/tab/$f; echo "updated $f"; if [ $f = dns-watch.sh ]; then sudo systemctl restart tab-dns; fi; fi; done; sudo /usr/bin/systemctl restart tab && for i in 1 2 3 4 5 6 7 8 9 10; do curl -sf localhost:8787/api/health && break; sleep 1; done; echo'
} finally { Pop-Location }
