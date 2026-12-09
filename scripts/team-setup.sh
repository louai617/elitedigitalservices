#!/usr/bin/env bash
#
# Install the EMS Team workspace (team.elitemedia.qa) on the VPS, next to the
# website. Run as root ON THE VPS, after vps-setup.sh has run once:
#
#   bash /var/www/ems/scripts/team-setup.sh
#
# Safe to re-run. It never touches the website, the Real Estate sites or any
# other database: it only adds its own database, service and nginx site.
#
#   1. PostgreSQL + a dedicated `ems_team` database and user
#   2. team/.env (database URL, files folder), mode 600
#   3. install, migrate the database, build
#   4. systemd service `ems-team` on port 3010
#   5. nginx site for team.<domain>, HTTPS once its DNS record points here
#   6. nightly database backup, kept 14 days
#   7. your first account (Project Manager), if none exists yet
#   8. portfolio: imports the website's projects once, and connects the website
#      so it shows what is published in the CRM
#   9. SEO engine: secrets, the 10-minute scheduler, importing existing articles

set -euo pipefail

DOMAIN="elitemedia.qa"
HOST="team.${DOMAIN}"
APP_DIR="/var/www/ems"
TEAM_DIR="${APP_DIR}/team"
FILES_DIR="/var/www/ems-team-files"
PORTFOLIO_MEDIA_DIR="/var/www/ems-media/portfolio"   # served by nginx at elitemedia.qa/media/portfolio/
INSIGHTS_MEDIA_DIR="/var/www/ems-media/insights"     # article covers, served at elitemedia.qa/media/insights/
SITE_ENV="${APP_DIR}/.env.local"
BACKUP_DIR="/var/backups/ems-team"
APP_USER="ems"
PORT=3010
DB_NAME="ems_team"
DB_USER="ems_team"

bold() { printf '\n\033[1m%s\033[0m\n' "$1"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$1"; }
fail() { printf '  \033[31m✗\033[0m %s\n' "$1" >&2; exit 1; }
as_app() { sudo -u "$APP_USER" -H bash -c "cd '$TEAM_DIR' && $1"; }

[ "$(id -u)" -eq 0 ] || fail "Run as root."
[ -d "$APP_DIR/.git" ] || fail "Run vps-setup.sh first (no site at $APP_DIR)."
export DEBIAN_FRONTEND=noninteractive

# Latest code (the team app lives in the same repository as the website).
sudo -u "$APP_USER" git -C "$APP_DIR" pull -q --ff-only || warn "could not pull; using the code already there"
[ -d "$TEAM_DIR" ] || fail "No team/ folder in $APP_DIR — is the code up to date?"

# ------------------------------------------------------------ 1. database --
bold "1/9  Database"
if ! command -v psql >/dev/null; then
  apt-get update -qq && apt-get install -y -qq postgresql >/dev/null
fi
systemctl enable --now postgresql >/dev/null 2>&1 || true
ok "PostgreSQL $(psql --version | awk '{print $3}')"
# Fonts for article covers (Latin + Arabic), rendered on the server.
dpkg -s fonts-noto-core >/dev/null 2>&1 || apt-get install -y -qq fonts-dejavu-core fonts-noto-core >/dev/null || warn "couldn't install cover fonts"

ENV_FILE="$TEAM_DIR/.env"
if [ -f "$ENV_FILE" ] && grep -q '^DATABASE_URL=' "$ENV_FILE"; then
  ok "keeping existing database credentials"
else
  DB_PASS=$(openssl rand -hex 24)
  if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
    sudo -u postgres psql -qc "ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}';"
  else
    sudo -u postgres psql -qc "CREATE ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}';"
  fi
  sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 \
    || sudo -u postgres psql -qc "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"
  umask 077
  cat > "$ENV_FILE" <<ENV
DATABASE_URL="postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}"
FILES_DIR="${FILES_DIR}"
ENV
  umask 022
  ok "created database ${DB_NAME} (password generated, stored only in team/.env)"
fi

# Settings both apps need for the portfolio link (added once, kept after).
add_env() { grep -q "^$2=" "$1" 2>/dev/null || echo "$2=\"$3\"" >> "$1"; }
# (`|| true`: no match yet is normal, and must not stop the script under pipefail.)
SECRET=$( { grep -h '^PORTFOLIO_REVALIDATE_SECRET=' "$ENV_FILE" "$SITE_ENV" 2>/dev/null || true; } | head -1 | cut -d'"' -f2)
[ -n "$SECRET" ] || SECRET=$(openssl rand -hex 32)
add_env "$ENV_FILE" PORTFOLIO_MEDIA_DIR "$PORTFOLIO_MEDIA_DIR"
add_env "$ENV_FILE" WEBSITE_REVALIDATE_URL "http://127.0.0.1:3000/api/revalidate-portfolio"
add_env "$ENV_FILE" PORTFOLIO_REVALIDATE_SECRET "$SECRET"
add_env "$ENV_FILE" PUBLIC_SITE_URL "https://${DOMAIN}"
# SEO engine: encryption key for stored API keys/OAuth tokens, scheduler secret, media.
add_env "$ENV_FILE" SEO_ENCRYPTION_KEY "$(openssl rand -hex 32)"
add_env "$ENV_FILE" SEO_CRON_SECRET "$(openssl rand -hex 24)"
add_env "$ENV_FILE" INSIGHTS_MEDIA_DIR "$INSIGHTS_MEDIA_DIR"
add_env "$ENV_FILE" TEAM_PUBLIC_URL "https://${HOST}"
add_env "$ENV_FILE" WEBSITE_INTERNAL_URL "http://127.0.0.1:3000"
add_env "$ENV_FILE" WEBSITE_INSIGHTS_REVALIDATE_URL "http://127.0.0.1:3000/api/revalidate-insights"
# Failure alerts go to the same Telegram chat as the website's contact form.
for k in TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID; do
  v=$( { grep -h "^$k=" "$SITE_ENV" 2>/dev/null || true; } | head -1 | cut -d= -f2- | tr -d '"')
  [ -n "$v" ] && add_env "$ENV_FILE" "$k" "$v"
done

# ---------------------------------------------------------------- 2. files --
bold "2/9  Files folder"
mkdir -p "$FILES_DIR" "$PORTFOLIO_MEDIA_DIR" "$INSIGHTS_MEDIA_DIR"
chown "$APP_USER:$APP_USER" "$PORTFOLIO_MEDIA_DIR" "$INSIGHTS_MEDIA_DIR"
chmod 755 "$PORTFOLIO_MEDIA_DIR" "$INSIGHTS_MEDIA_DIR"
chown -R "$APP_USER:$APP_USER" "$FILES_DIR" "$TEAM_DIR"
chmod 700 "$FILES_DIR"
chmod 600 "$ENV_FILE"
ok "uploads go to $FILES_DIR (private: served only to signed-in project members)"

# ---------------------------------------------------------------- 3. build --
bold "3/9  Install, migrate, build"
as_app "npm ci --no-audit --no-fund --loglevel=error"
as_app "npx prisma migrate deploy" | grep -E "applied|No pending" || true
as_app "npm run build --silent" >/dev/null
ok "built"

# -------------------------------------------------------------- 4. service --
bold "4/9  Service"
cat > /etc/systemd/system/ems-team.service <<UNIT
[Unit]
Description=EMS Team workspace (Next.js)
After=network.target postgresql.service
Requires=postgresql.service

[Service]
Type=simple
User=${APP_USER}
WorkingDirectory=${TEAM_DIR}
Environment=NODE_ENV=production
Environment=PORT=${PORT}
ExecStart=/usr/bin/npm run start
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable ems-team >/dev/null 2>&1
systemctl restart ems-team
for i in $(seq 1 30); do curl -fs -o /dev/null "http://127.0.0.1:${PORT}/api/health" && break; sleep 1; done
curl -fs -o /dev/null "http://127.0.0.1:${PORT}/api/health" && ok "running on port ${PORT}" || fail "not responding — journalctl -u ems-team -n 50"

# ---------------------------------------------------------------- 5. nginx --
bold "5/9  Web server"
SITE=/etc/nginx/sites-available/ems-team
if [ ! -f "$SITE" ]; then
  cat > "$SITE" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name ${HOST};

    # Deliverables (photo sets, video cuts) are uploaded through the app.
    client_max_body_size 260m;
    proxy_request_buffering off;

    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        # Overwritten, not appended: the login rate limit trusts this header.
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
}
NGINX
  ln -sf "$SITE" /etc/nginx/sites-enabled/ems-team
  nginx -t -q && systemctl reload nginx
  ok "nginx site for ${HOST}"
else
  ok "nginx site already there (certbot's HTTPS lines kept)"
fi

SERVER_IP=$(curl -fs4 --max-time 10 https://api.ipify.org || hostname -I | awk '{print $1}')
DNS_IP=$(dig +short "$HOST" A @1.1.1.1 | tail -1)
if [ -d "/etc/letsencrypt/live/${HOST}" ]; then
  ok "HTTPS active for ${HOST}"
elif [ "$DNS_IP" = "$SERVER_IP" ]; then
  certbot --nginx -d "$HOST" --non-interactive --agree-tos --register-unsafely-without-email --redirect -q \
    && ok "HTTPS active for ${HOST}" || warn "certbot failed — re-run this script in a few minutes"
else
  warn "HTTPS waits for DNS: add  A  team  ${SERVER_IP}  in Routedge, then re-run this script"
fi

# -------------------------------------------------------------- 6. backups --
bold "6/9  Backups"
mkdir -p "$BACKUP_DIR" && chmod 700 "$BACKUP_DIR"
cat > /etc/cron.d/ems-team-backup <<CRON
# Nightly database dump for EMS Team, 14 days kept.
SHELL=/bin/bash
30 2 * * * root sudo -u postgres pg_dump ${DB_NAME} | gzip > ${BACKUP_DIR}/${DB_NAME}-\$(date +\%F).sql.gz && find ${BACKUP_DIR} -name '*.sql.gz' -mtime +14 -delete
CRON
ok "nightly at 02:30 → ${BACKUP_DIR}"

# -------------------------------------------------------- 7. first account --
bold "7/9  Accounts"
USERS=$(sudo -u postgres psql -d "$DB_NAME" -tAc 'SELECT count(*) FROM "User"')
if [ "$USERS" = "0" ]; then
  echo "  Create your own account (Project Manager — full access):"
  as_app "node scripts/create-user.mjs --role PROJECT_MANAGER" </dev/tty
  echo "  Add the CEO and everyone else from the Team page once you're signed in."
else
  ok "${USERS} account(s) exist — manage them from the Team page"
fi

# ------------------------------------------------------------ 8. portfolio --
bold "8/9  Portfolio"
as_app "node scripts/import-portfolio.mjs" | sed 's/^/  /'
# Point the website at the CRM, then restart it so it reads the new settings.
if ! grep -q '^PORTFOLIO_API_URL=' "$SITE_ENV" 2>/dev/null; then
  add_env "$SITE_ENV" PORTFOLIO_API_URL "http://127.0.0.1:${PORT}"
  add_env "$SITE_ENV" PORTFOLIO_REVALIDATE_SECRET "$SECRET"
  chown "$APP_USER:$APP_USER" "$SITE_ENV"; chmod 600 "$SITE_ENV"
  sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && npm run build --silent" >/dev/null && systemctl restart ems
  ok "website now shows the portfolio published in the CRM"
else
  ok "website already connected"
fi

# ------------------------------------------------------------ 9. SEO engine --
bold "9/9  SEO & Insights engine"
# Scheduler: every 10 minutes, one at a time. The secret is read from the
# team .env at run time, so it never sits in the cron file.
cat > /usr/local/bin/ems-seo-tick <<'TICK'
#!/usr/bin/env bash
SECRET=$(grep -h '^SEO_CRON_SECRET=' /var/www/ems/team/.env | cut -d'"' -f2)
exec flock -n /run/ems-seo-tick.lock curl -fsS -m 1700 -X POST -H "x-seo-cron-secret: ${SECRET}" http://127.0.0.1:3010/api/seo/tick -o /dev/null
TICK
chmod 755 /usr/local/bin/ems-seo-tick
cat > /etc/cron.d/ems-team-seo <<'CRON'
# EMS SEO engine: discovery, writing, publishing, Search Console sync, refresh scans.
*/10 * * * * root /usr/local/bin/ems-seo-tick
CRON
# The website's old built-in generator is replaced by the engine.
rm -f /etc/cron.d/ems-blog
ok "scheduler every 10 minutes (daily run time is set in SEO → Settings)"
/usr/local/bin/ems-seo-tick || true   # first run creates the default categories and sources
as_app "node scripts/import-insights.mjs '${APP_DIR}/content/posts'" | sed 's/^/  /'
# The website reads Insights from the CRM now; rebuild it with the new pages.
sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && npm ci --no-audit --no-fund --loglevel=error && npm run build --silent" >/dev/null && systemctl restart ems
ok "website rebuilt with the new Insights pages"

printf '\n\033[1mDone\033[0m\n'
if [ -d "/etc/letsencrypt/live/${HOST}" ]; then
  echo "  Open https://${HOST}"
else
  echo "  1. In Routedge DNS add:   A   team   ${SERVER_IP}"
  echo "  2. Wait ~15 minutes, then run this script again for HTTPS."
  echo "  3. Open https://${HOST}"
fi
echo "  SEO engine: open https://${HOST}/seo → Settings, paste your Gemini API key, then connect Search Console."
echo "  Forgot a password? On the server:  cd ${TEAM_DIR} && sudo -u ${APP_USER} node scripts/create-user.mjs"
