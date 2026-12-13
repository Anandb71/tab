#!/bin/bash
# Runs on the AWS host (kept at /opt/tab/web-release.sh). Unpacks /tmp/web.tgz as a new release
# and switches the site to it in one step. Each site address calls the API on its own origin, so
# the release is kept twice: as built (for web.3-6-128-144.sslip.io) and with the API origin
# rewritten (for solistair.cv).
set -euo pipefail
FROM="${1:-https://web.3-6-128-144.sslip.io}"
TO="https://solistair.cv"
R="/srv/web/releases/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$R/site"
tar -xzf /tmp/web.tgz -C "$R/site"
test -f "$R/site/index.html"
cp -a "$R/site" "$R/apex"
files=$(grep -rlF "$FROM" "$R/apex" || true)
count=0
if [ -n "$files" ]; then
  count=$(echo "$files" | wc -l)
  echo "$files" | xargs -d '\n' sed -i "s#${FROM}#${TO}#g"
fi
for name in site apex; do
  if [ -d "/srv/web/$name" ] && [ ! -L "/srv/web/$name" ]; then rm -rf "/srv/web/$name"; fi
  ln -sfn "$R/$name" "/srv/web/$name.tmp"
  mv -T "/srv/web/$name.tmp" "/srv/web/$name"
done
ls -1dt /srv/web/releases/* | tail -n +4 | xargs -r rm -rf
rm -f /tmp/web.tgz
if [ "$count" -eq 0 ]; then
  echo "release $(basename "$R") live. Note: the build does not call $FROM, so every address uses the API address it was built with."
else
  echo "release $(basename "$R") live; API origin set per address in $count file(s)"
fi
