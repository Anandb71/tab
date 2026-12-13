#!/bin/bash
# Runs on the AWS host (systemd unit tab-dns, kept at /opt/tab/dns-watch.sh). Writes Caddy's
# configuration. It watches the domain's own nameserver and adds each solistair.cv hostname only
# once its record points here, so no certificate is requested for a name that cannot be validated
# yet (failed attempts are rate-limited by the certificate authority).
#
# What is served:
#   3-6-128-144.sslip.io, api.solistair.cv      the API
#   web.3-6-128-144.sslip.io, solistair.cv      the site, with the API under /api on the same origin
#   www.solistair.cv                            redirects to solistair.cv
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
    EXTRA=""
    for h in $LIVE; do
      case "$h" in
        api.solistair.cv) API_HOSTS="$API_HOSTS, $h" ;;
        solistair.cv) EXTRA="$EXTRA
solistair.cv {
	import site /srv/web/apex
}
" ;;
        www.solistair.cv) EXTRA="$EXTRA
www.solistair.cv {
	redir https://solistair.cv{uri}
}
" ;;
      esac
    done
    cat > /etc/caddy/Caddyfile <<EOF
# Written by /opt/tab/dns-watch.sh. Change that script, not this file.
(site) {
	encode gzip
	handle /api/* {
		reverse_proxy 127.0.0.1:8787
	}
	handle {
		root * {args[0]}
		@assets path /_next/static/*
		header @assets Cache-Control "public, max-age=31536000, immutable"
		@pages not path /_next/static/*
		header @pages Cache-Control "no-cache"
		try_files {path} {path}.html {path}/index.html /index.html
		file_server
	}
}

$API_HOSTS {
	encode gzip
	reverse_proxy 127.0.0.1:8787
}

web.3-6-128-144.sslip.io {
	import site /srv/web/site
}
$EXTRA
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
      /usr/local/bin/caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile 2>/dev/null && LAST="$LIVE"
    fi
    echo "$(date -u +%H:%M:%S) hostnames live:${LIVE:- none}"
  fi
  sleep 10
done
