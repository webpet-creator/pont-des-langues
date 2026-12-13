#!/usr/bin/env bash
# Installation complète de « ЯМ — Языковой мост » sur un serveur Ubuntu 22.04/24.04 neuf.
# Usage (en root, depuis le dossier du projet) :   bash setup.sh
# Relancer le script met le site à jour sans toucher aux données.
set -euo pipefail

APP_DIR=/opt/pont
DATA_DIR=/var/lib/pont
ENV_FILE=$APP_DIR/.env

if [ "$(id -u)" -ne 0 ]; then echo "Lance ce script en root (sudo bash setup.sh)"; exit 1; fi
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "==> 1/7 Paquets système"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y nodejs npm postgresql nginx certbot python3-certbot-nginx rsync ufw openssl
node -v

echo "==> 2/7 Fichiers du site"
id pont >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin pont
mkdir -p "$APP_DIR" "$DATA_DIR/uploads"
rsync -a --delete --exclude node_modules --exclude .env --exclude uploads --exclude .git "$SRC_DIR/" "$APP_DIR/"
cd "$APP_DIR"
npm ci --omit=dev --no-audit --no-fund

if [ ! -f "$ENV_FILE" ]; then
  echo "==> 3/7 Configuration (première installation)"
  read -rp "Nom de domaine (ex. yamost.ru) : " DOMAIN
  read -rp "E-mail(s) admin de Louis, séparés par des virgules : " ADMINS
  read -rp "Yandex OAuth ClientID (laisser vide pour plus tard) : " YID
  read -rp "Yandex OAuth Client secret : " YSECRET
  read -rp "Boîte Yandex d'envoi des codes (ex. yamost@yandex.ru) : " SMTPU
  read -rsp "Mot de passe d'application de cette boîte : " SMTPP; echo
  read -rp "E-mail de contact affiché dans la politique de confidentialité : " CONTACT
  DBPASS=$(openssl rand -hex 16)
  cat > "$ENV_FILE" <<EOF
DATABASE_URL=postgres://pont:$DBPASS@127.0.0.1:5432/pont
PORT=3000
BASE_URL=https://$DOMAIN
APP_SECRET=$(openssl rand -hex 32)
ADMIN_EMAILS=$ADMINS
YANDEX_CLIENT_ID=$YID
YANDEX_CLIENT_SECRET=$YSECRET
SMTP_HOST=smtp.yandex.ru
SMTP_PORT=465
SMTP_USER=$SMTPU
SMTP_PASS=$SMTPP
MAIL_FROM=ЯМ — Языковой мост <$SMTPU>
OPERATOR_NAME=Louis Kantala Sansi
CONTACT_EMAIL=$CONTACT
UPLOAD_DIR=$DATA_DIR/uploads
EOF
  chmod 600 "$ENV_FILE"

  echo "==> 4/7 Base de données PostgreSQL"
  systemctl enable --now postgresql
  runuser -u postgres -- psql -v ON_ERROR_STOP=1 -c "CREATE USER pont WITH PASSWORD '$DBPASS';" || runuser -u postgres -- psql -c "ALTER USER pont WITH PASSWORD '$DBPASS';"
  runuser -u postgres -- psql -c "CREATE DATABASE pont OWNER pont;" || true
else
  echo "==> 3-4/7 Configuration existante conservée ($ENV_FILE)"
  DOMAIN=$(grep '^BASE_URL=' "$ENV_FILE" | sed 's#BASE_URL=https\?://##')
fi
chown -R pont:pont "$APP_DIR" "$DATA_DIR"
chmod 600 "$ENV_FILE"

echo "==> 5/7 Service systemd"
cat > /etc/systemd/system/pont.service <<EOF
[Unit]
Description=ЯМ — Языковой мост
After=network.target postgresql.service

[Service]
User=pont
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
ReadWritePaths=$DATA_DIR

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable pont
systemctl restart pont

echo "==> 6/7 Nginx"
cat > /etc/nginx/sites-available/pont <<EOF
server {
  listen 80;
  server_name $DOMAIN www.$DOMAIN;
  client_max_body_size 10m;
  location /api/chat/stream {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Connection '';
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_buffering off;
    proxy_read_timeout 1h;
  }
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
  }
}
EOF
ln -sf /etc/nginx/sites-available/pont /etc/nginx/sites-enabled/pont
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
ufw allow OpenSSH >/dev/null; ufw allow 'Nginx Full' >/dev/null; ufw --force enable >/dev/null

echo "==> 7/7 Certificat HTTPS"
# (re)met en place le certificat à chaque exécution : la config Nginx ci-dessus vient d'être réécrite
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect --keep-until-expiring \
  || echo "!! HTTPS pas encore actif : le domaine ne pointe peut-être pas encore vers ce serveur. Relance plus tard : certbot --nginx -d $DOMAIN"

sleep 2
systemctl --no-pager --lines=5 status pont || true
echo
echo "Terminé. Le site : https://$DOMAIN"
echo "Journal du site : journalctl -u pont -f"
