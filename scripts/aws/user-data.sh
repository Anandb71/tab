#!/bin/bash
# First-boot setup for the AWS host (Amazon Linux 2023). No secrets in here: the app bundle,
# its .env and the two host scripts are copied over SSH afterwards by scripts/aws/deploy.ps1,
# and the site by scripts/aws/web-watch.ps1.
#
# To rebuild the host from nothing: launch an instance with this file as user data (t3.small,
# security group with 80 and 443 open and 22 open to you), attach the Elastic IP, then run
#   pwsh scripts/aws/deploy.ps1
#   pwsh scripts/aws/web-watch.ps1 -Once
set -eux

dnf install -y -q bind-utils

# Node.js
curl -fsSL https://nodejs.org/dist/v22.12.0/node-v22.12.0-linux-x64.tar.xz -o /tmp/node.tar.xz
mkdir -p /opt/node
tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1
ln -sf /opt/node/bin/node /usr/local/bin/node

# Caddy: HTTPS with automatic certificates in front of the app and the site
curl -fsSL https://github.com/caddyserver/caddy/releases/download/v2.8.4/caddy_2.8.4_linux_amd64.tar.gz -o /tmp/caddy.tgz
tar -xzf /tmp/caddy.tgz -C /usr/local/bin caddy
chmod +x /usr/local/bin/caddy

mkdir -p /opt/tab /etc/caddy /srv/web /var/lib/caddy
chown -R ec2-user:ec2-user /opt/tab /srv/web

# Until /opt/tab/dns-watch.sh arrives and writes the real configuration (hostnames, HTTPS),
# Caddy only passes plain HTTP on the bare address to the app.
cat > /etc/caddy/Caddyfile <<'EOF'
http:// {
	reverse_proxy 127.0.0.1:8787
}
EOF

cat > /etc/systemd/system/caddy.service <<'EOF'
[Unit]
Description=Caddy
After=network-online.target
Wants=network-online.target

[Service]
Environment=XDG_DATA_HOME=/var/lib/caddy
Environment=XDG_CONFIG_HOME=/var/lib/caddy
ExecStart=/usr/local/bin/caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
ExecReload=/usr/local/bin/caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
Restart=always
RestartSec=2
LimitNOFILE=1048576

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/tab.service <<'EOF'
[Unit]
Description=Tab API
After=network-online.target
Wants=network-online.target

[Service]
User=ec2-user
WorkingDirectory=/opt/tab
Environment=PORT=8787
Environment=NODE_ENV=production
ExecStart=/usr/local/bin/node /opt/tab/server.mjs
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF

# Writes Caddy's configuration and adds each solistair.cv hostname once its DNS record points
# here (scripts/aws/dns-watch.sh). It keeps restarting quietly until deploy.ps1 has copied it.
cat > /etc/systemd/system/tab-dns.service <<'EOF'
[Unit]
Description=Tab: add hostnames to Caddy once their DNS points here
After=network-online.target caddy.service

[Service]
ExecStart=/bin/bash /opt/tab/dns-watch.sh
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now caddy
systemctl enable tab
systemctl enable --now tab-dns
touch /opt/tab/.ready
