#!/bin/bash
# Runs on the AWS host. Watches the domain's own nameserver and adds each hostname to Caddy
# only once its record points here, so no certificate is requested for a name that cannot
# be validated yet (failed attempts are rate-limited by the certificate authority).
IP=3.6.128.144
NS=ns1.hola.cv
LAST="init"
while true; do
  LIVE=""
  for h in api.solistair.cv solistair.cv www.solistair.cv; do
    if dig +short +time=3 +tries=1 @"$NS" "$h" A 2>/dev/null | grep -qx "$IP"; then LIVE="$LIVE $h"; fi
  done
  if [ "$LIVE" != "$LAST" ]; then
    API_HOSTS="3-6-128-144.sslip.io"
    WEB_HOSTS="web.3-6-128-144.sslip.io"
    for h in $LIVE; do
      case "$h" in
        api.*) API_HOSTS="$API_HOSTS, $h" ;;
        *) WEB_HOSTS="$WEB_HOSTS, $h" ;;
      esac
    done
    cat > /etc/caddy/Caddyfile <<EOF
$API_HOSTS {
	encode gzip
	reverse_proxy 127.0.0.1:8787
}

$WEB_HOSTS {
	encode gzip
	root * /srv/web/site
	try_files {path} {path}.html {path}/index.html /index.html
	file_server
}

# Plain HTTP on the bare address, for checks.
http:// {
	reverse_proxy 127.0.0.1:8787
}
EOF
    # A name that failed validation earlier is throttled per certificate account, so the
    # first time a real hostname goes live it starts with a fresh account.
    if [ -n "$LIVE" ] && [ ! -f /var/lib/caddy/.fresh-account ]; then
      rm -rf /var/lib/caddy/caddy/acme/*/users
      touch /var/lib/caddy/.fresh-account
      systemctl restart caddy && LAST="$LIVE"
    else
      /usr/local/bin/caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile && LAST="$LIVE"
    fi
    echo "$(date -u +%H:%M:%S) hostnames live:${LIVE:- none}"
  fi
  sleep 10
done
