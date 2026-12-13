#!/bin/bash
# First-boot setup for the Tab API host (Amazon Linux 2023). No secrets in here:
# the app bundle and its .env are copied over SSH afterwards (see scripts/aws/deploy.ps1).
set -eux

# Node.js
curl -fsSL https://nodejs.org/dist/v22.12.0/node-v22.12.0-linux-x64.tar.xz -o /tmp/node.tar.xz
mkdir -p /opt/node
tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1
ln -sf /opt/node/bin/node /usr/local/bin/node

# Caddy: HTTPS with automatic certificates in front of the app
curl -fsSL https://github.com/caddyserver/caddy/releases/download/v2.8.4/caddy_2.8.4_linux_amd64.tar.gz -o /tmp/caddy.tgz
tar -xzf /tmp/caddy.tgz -C /usr/local/bin caddy
chmod +x /usr/local/bin/caddy

mkdir -p /opt/tab /etc/caddy /srv/web /var/lib/caddy
chown -R ec2-user:ec2-user /opt/tab /srv/web

cat > /etc/caddy/Caddyfile <<'EOF'
api.solistair.cv {
	encode gzip
	reverse_proxy 127.0.0.1:8787
}

# Plain HTTP on the bare address, for checks before DNS points here.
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

# ec2-user may restart the two services without a password (used by the deploy script).
cat > /etc/sudoers.d/tab <<'EOF'
ec2-user ALL=(root) NOPASSWD: /usr/bin/systemctl restart tab, /usr/bin/systemctl restart caddy, /usr/bin/systemctl reload caddy, /usr/bin/systemctl status tab, /usr/bin/journalctl
EOF
chmod 440 /etc/sudoers.d/tab

systemctl daemon-reload
systemctl enable --now caddy
systemctl enable tab
touch /opt/tab/.ready
