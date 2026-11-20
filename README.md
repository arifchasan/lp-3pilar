# BMI Monitoring

A production-ready BMI (Body Mass Index) health monitoring web application. Members record weight
and height, and the app calculates BMI, classifies it using WHO adult categories, tracks trends,
healthy weight ranges and goal progress. Administrators get role-based access to account management
and platform statistics.

Built with **Node.js + Express 4 + MySQL 8 + EJS**, deployable natively under **PM2 + Nginx** or with
**Docker Compose**.

---

## 1. Overview

| Item | Value |
| --- | --- |
| Application | BMI Monitoring (`bni-monitoring`) |
| Default URL (dev) | <http://localhost:3000> |
| Default admin | `admin@example.com` (from `SEED_ADMIN_PASSWORD`) |
| Demo member | `demo@example.com` (from `SEED_DEMO_PASSWORD`) |
| Node.js | >= 20 (Node 22 LTS recommended) |
| Database | MySQL 8.0+ (MariaDB 10.4+ also works locally) |
| Process manager | PM2 (cluster mode) |
| License | Private / internal |

> The folder name `bnimonitoring` is kept as the project directory; the product name is **BMI
> Monitoring** throughout the code, UI and documentation.

### What it does

- **Members** register, sign in, and maintain a private history of weight/height measurements.
- BMI is computed on write (`weight / height²`) and stored with its WHO category so history stays
  reproducible even if display rules change later.
- Dashboard shows current BMI, weight change, 30-reading average, a server-rendered SVG trend chart,
  healthy weight band for the member's height, and target-weight progress.
- **Administrators** see platform statistics, search accounts, change roles, and activate/deactivate
  accounts. Safety guards prevent self-demotion and removal of the last active administrator.
- JSON API for measurements (session-authenticated, CSRF-protected, same-origin only).
- CSV export of personal history.

---

## 2. Features

### Member features

- Registration, sign-in, sign-out, password change.
- Profile management: name, height, target weight, date of birth.
- Measurement create/update/delete with notes and UTC timestamp.
- Automatic BMI and category: Underweight (`< 18.5`), Healthy weight (`18.5–24.9`),
  Overweight (`25–29.9`), Obesity (`≥ 30`).
- Dashboard metrics, trend chart (last 30 readings), healthy weight range, goal progress.
- Searchable/filterable measurement history with pagination.
- CSV export (UTF-8 BOM so Excel opens it correctly).
- Responsive, keyboard-accessible UI with loading, empty, success and error states.

### Administrative features

- Role-based access (`user`, `admin`).
- Platform metrics: users, active users, admins, measurements, 7-day activity, average BMI.
- User search and filters (role, status).
- Promote/demote roles; activate/deactivate accounts (deactivated users are signed out).
- Guards: cannot change own role/status; cannot remove the last active admin.

### Platform features

- Centralised error handling with JSON/HTML negotiation and request ids.
- Structured Winston logs with daily rotation, redaction and separate error log.
- Health endpoints: `GET /health` (liveness), `GET /health/ready` (database + migrations).
- MySQL-backed sessions shared across PM2 cluster workers; automatic expired-session cleanup.
- Security: Helmet CSP, CSRF synchroniser tokens, rate limiting, bcrypt hashing, parameterised SQL,
  strict output escaping, same-origin API, hardened cookies.
- Graceful shutdown on `SIGINT`/`SIGTERM` with a 10-second force-exit guard.
- Migrations, seeders, backups, Docker and native deployment instructions.

---

## 3. Technology stack

| Layer | Choice | Why |
| --- | --- | --- |
| Runtime | Node.js 22 LTS | Supported LTS, native `fetch`, modern async |
| Web framework | Express 4.22 | Stable, minimal, huge ecosystem |
| Database | MySQL 8.0 (InnoDB, utf8mb4) | Relational integrity, transactions, mature ops |
| DB driver | `mysql2/promise` | Prepared statements, pooling, no callback pyramid |
| Templating | EJS 3 | Server-rendered HTML, no build step |
| Sessions | `express-session` + custom MySQL store | Shared across cluster workers |
| Security | Helmet, express-rate-limit, bcryptjs | Headers, throttling, password hashing |
| Validation | Custom `FieldValidator` | One consistent contract for forms and API |
| Logging | Winston + daily-rotate-file | Structured JSON files with retention |
| Tests | Vitest + Supertest + real MySQL | Unit + HTTP + database integration |
| Ops | PM2, Docker Compose, Nginx, Let's Encrypt | Process supervision, reproducible deploys, TLS |

No frontend framework or bundler is used: the UI is semantic HTML, one CSS file and one progressive
enhancement script.

---

## 4. System requirements

- **Node.js** 20+ (22 LTS recommended) and npm 10+.
- **MySQL** 8.0+ (MariaDB 10.4+ is compatible for local development).
- **Docker** 24+ with Compose v2 (for container deployment only).
- **Nginx** and a domain name (native production).
- 512 MB RAM minimum; 1 GB recommended with PM2 cluster.

---

## 5. Architecture

```text
project-root/
├── src/
│   ├── config/
│   │   ├── app.js             # Express app factory, middleware, security headers
│   │   ├── database.js        # mysql2 pool, transactions, health checks
│   │   ├── env.js             # dotenv loading + fail-fast validation
│   │   └── session.js         # MySQL session store + session middleware
│   ├── controllers/           # HTTP concerns (web pages + JSON API)
│   ├── services/              # business rules, transactions, aggregation
│   ├── repositories/          # parameterised SQL only
│   ├── models/                # BMI domain logic, row serialisers
│   ├── routes/                # web, API and health route composition
│   ├── middlewares/           # auth, CSRF, flash, rate limits, errors, locals
│   ├── validators/            # request validation per feature
│   ├── utils/                 # logger, errors, validation, chart, formatting
│   ├── views/                 # EJS templates + partials
│   ├── public/                # CSS, browser JS, SVG assets
│   ├── database/
│   │   ├── migrations/        # ordered .sql files
│   │   └── seeds/             # (seeding lives in scripts/seed.js)
│   └── server.js              # HTTP server, PM2 readiness, graceful shutdown
├── tests/
│   ├── unit/                  # BMI, validation, chart, password/CSRF
│   ├── integration/           # auth, measurements, admin, security, health
│   └── setup/                 # test env, DB bootstrap, helpers
├── scripts/                   # migrate, seed, create-admin, backup, restore, probes
├── docker/                    # Dockerfile + entrypoint
├── deployment/nginx/          # production Nginx/TLS example
├── logs/                      # runtime logs (git-ignored)
├── ecosystem.config.js        # PM2 cluster configuration
├── docker-compose.yml         # app + MySQL 8 + volume + health checks
├── vitest.config.mjs
├── eslint.config.mjs
├── .prettierrc.json
├── .env.example
└── package.json / package-lock.json
```

### Request lifecycle

```text
HTTP request
  → Helmet / compression / request id + access logging
  → static assets (/static)
  → session (MySQL store)
  → view locals
  → CSRF verification (unsafe methods)
  → flash messages
  → user loading (active-account check)
  → route middleware (auth, role, rate limit)
  → controller → validator → service → repository → MySQL
  → EJS render or JSON response
  → centralised error handler (HTML or JSON)
```

Controllers never build SQL; repositories never decide business rules; services never touch
`req`/`res`. This keeps HTTP, domain and persistence concerns independently testable.

### Roles

| Role | Capabilities |
| --- | --- |
| Anonymous | Sign in, register, health endpoints |
| `user` | Own dashboard, measurements, profile, password, CSV export, own API data |
| `admin` | Everything a user can do, plus `/admin` and `/admin/users` |

Every measurements query is scoped by the authenticated `user_id`; ownership is enforced in SQL and
again in the service layer. Admins cannot read other members' measurement histories.

---

## 6. Database schema

```text
users
  id, name, email (unique), password_hash, role ENUM(user,admin),
  height_cm, target_weight_kg, birth_date, is_active, last_login_at,
  created_at, updated_at
  indexes: uq_users_email, idx_users_role_active, idx_users_created_at
  checks: height 80–260 cm, target weight 20–400 kg

measurements
  id, user_id → users.id (ON DELETE CASCADE), weight_kg, height_cm,
  bmi, category ENUM(underweight,normal,overweight,obese),
  notes, measured_at, created_at, updated_at
  indexes: idx_measurements_user_measured (user_id, measured_at),
           idx_measurements_user_bmi, idx_measurements_measured_at
  checks: weight 20–400 kg, height 80–260 cm, bmi 0–100

sessions
  sid (primary key), data JSON text, expires_at, created_at
  index: idx_sessions_expires_at

schema_migrations
  id (filename, primary key), applied_at
```

Notes:

- InnoDB + `utf8mb4_unicode_ci` throughout.
- Timestamps are stored as `DATETIME` and treated as **UTC wall-clock time**. Inputs are labelled
  `(UTC)` in the UI and rendered in UTC by `src/utils/format.js`.
- Migrations are forward-only; use a database backup before destructive changes.
- Deleting a user cascades to their measurements (sessions are cleaned on expiry).

---

## 7. Installation (local development)

### 7.1 Clone and install

```bash
git clone <repository-url> bnimonitoring
cd bnimonitoring
npm ci
cp .env.example .env
```

Generate a session secret and place it in `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 7.2 Create the database

```bash
mysql -u root -p -e "
  CREATE DATABASE bnimonitoring CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'bnimonitoring'@'localhost' IDENTIFIED BY 'change_me';
  GRANT ALL PRIVILEGES ON bnimonitoring.* TO 'bnimonitoring'@'localhost';
  FLUSH PRIVILEGES;"
```

### 7.3 Run migrations, seed and start

```bash
npm run migrate
npm run seed          # optional demo data + admin
npm run dev           # Node --watch on http://localhost:3000
```

Sign in with the seeded admin (`admin@example.com` / `SEED_ADMIN_PASSWORD`) or the demo member
(`demo@example.com` / `SEED_DEMO_PASSWORD`), then **change the passwords**.

### 7.4 Local XAMPP / MariaDB via Unix socket

If MySQL only listens on a socket (common with XAMPP), set in `.env`:

```env
DB_SOCKET=/Applications/XAMPP/xamppfiles/var/mysql/mysql.sock
DB_USER=root
DB_PASSWORD=
```

Create the database with `npm run migrate -- --create-database`, then `npm run seed`.

---

## 8. Environment configuration

Copy `.env.example` to `.env`. `.env` is git-ignored and must never be committed.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | no | `development` | `development`, `test`, `staging`, `production` |
| `APP_NAME` | no | `BMI Monitoring` | Displayed name |
| `APP_HOST` | no | `0.0.0.0` | Bind address |
| `APP_PORT` | no | `3000` | HTTP port |
| `APP_URL` | recommended | `http://localhost:3000` | Public origin; must match browser origin |
| `TRUST_PROXY` | production | `0` | Proxy hops/expression for Nginx (`1`) |
| `DB_HOST` / `DB_PORT` | no | `127.0.0.1` / `3306` | MySQL TCP endpoint |
| `DB_SOCKET` | no | – | Unix socket; overrides host/port when set |
| `DB_NAME` | yes | `bnimonitoring` | Database name |
| `DB_USER` | yes | `root` | Database user |
| `DB_PASSWORD` | yes | – | Database password (can be empty locally only) |
| `DB_CONNECTION_LIMIT` | no | `10` | Pool size |
| `DB_CONNECT_TIMEOUT` | no | `10000` | Connection timeout (ms) |
| `SESSION_SECRET` | **yes** | – | ≥ 32 chars in production; rotates invalidate sessions |
| `SESSION_TTL_HOURS` | no | `24` | Session lifetime |
| `SESSION_COOKIE_NAME` | no | `bni.sid` | Cookie name |
| `COOKIE_SECURE` | production | auto (`true` in prod) | Force `Secure` cookie flag |
| `BCRYPT_ROUNDS` | no | `12` | Password hashing cost (8–15) |
| `RATE_LIMIT_AUTH_MAX` | no | `10` | Login/register attempts per window/IP |
| `RATE_LIMIT_API_MAX` | no | `300` | API requests per window/IP |
| `RATE_LIMIT_WINDOW_MINUTES` | no | `15` | Rate-limit window |
| `LOG_LEVEL` | no | `info` | `error`, `warn`, `info`, `http`, `debug` |
| `LOG_DIR` | no | `./logs` | Log directory (relative to project root) |
| `LOG_TO_CONSOLE` | no | `true` in dev | Mirror logs to stdout (Docker/PM2) |
| `SEED_ADMIN_*` / `SEED_DEMO_*` | seeding | examples | Seeder credentials |

Startup validation fails fast with a list of missing or invalid variables. Production additionally
warns when `APP_URL` is not HTTPS or `COOKIE_SECURE` is disabled.

**Credentials are never hardcoded** and `.env` is excluded from Git, Docker build context and the
frontend.

---

## 9. Migrations and seeding

```bash
npm run migrate                  # apply pending migrations
npm run migrate -- --status      # show applied/pending files
npm run migrate -- --create-database   # create DB if credentials allow
npm run seed                     # idempotent admin/demo seed + demo history
npm run create-admin -- ops@example.com "S3curePassw0rd" "Ops Admin"
```

- Migration files live in `src/database/migrations`, run in filename order, and are recorded in
  `schema_migrations`. Applied files are never re-run.
- `npm run seed` is safe to repeat: existing users keep their passwords; demo measurements are only
  inserted when the demo account has none.
- `npm run create-admin` creates an administrator or promotes/resets an existing account to admin.
- **Never run seeds in production with example credentials**; edit `SEED_*` first or use
  `create-admin`.

---

## 10. Development commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Node `--watch` server with restart on change |
| `npm start` | Production entry point (`node src/server.js`) |
| `npm run migrate` / `migrate:status` | Apply / inspect migrations |
| `npm run seed` | Seed admin, demo user and demo measurements |
| `npm run create-admin -- <email> <password> [name]` | Provision administrator |
| `npm test` | Run all 91 unit + integration tests |
| `npm run test:watch` | Watch mode |
| `npm run test:coverage` | Coverage report in `coverage/` |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run format` / `format:check` | Prettier |
| `npm run healthcheck` | HTTP readiness probe against the local port |
| `npm run db:backup` / `db:restore -- <file>` | Backup / restore helpers |

The test suite uses a separate database (`TEST_DB_NAME`, default `bnimonitoring_test`), created and
migrated automatically by `tests/setup/globalSetup.mjs`.

---

## 11. Production deployment with PM2

```bash
# In the application directory, as the deploy user
npm ci --omit=dev
npm run migrate
npm run seed            # optional, first deploy only
sudo npm install -g pm2
pm2 start ecosystem.config.js --env production
pm2 status
pm2 logs bni-monitoring --lines 100
pm2 save
pm2 startup systemd     # run the printed command with sudo
```

`ecosystem.config.js` provides:

- `name`: `bni-monitoring`, `script`: `src/server.js`, cluster mode (`instances: max`).
- `wait_ready: true` (the server calls `process.send('ready')` after listening).
- `max_memory_restart: 400M`, autorestart with backoff, `min_uptime` guard.
- `kill_timeout: 12000` so graceful shutdown can finish.
- Separate `logs/pm2-out.log` / `logs/pm2-error.log` with timestamps.

Zero-downtime release:

```bash
git pull --ff-only
npm ci --omit=dev
npm run migrate
pm2 reload ecosystem.config.js --env production
pm2 status
```

Because sessions live in MySQL, reloading workers does not sign users out.

Install `pm2-logrotate` to bound PM2 logs:

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 20M
pm2 set pm2-logrotate:retain 14
```

---

## 12. Native Linux deployment (Ubuntu 22.04/24.04)

All commands assume Ubuntu with sudo, a DNS `A` record for `bmi.example.com`, and the repository at
`/home/bni/app`.

### 12.1 Install Node.js LTS

```bash
sudo apt update
sudo apt install -y curl ca-certificates gnupg git ufw
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v
```

### 12.2 Install and configure MySQL 8

```bash
sudo apt install -y mysql-server
sudo systemctl enable --now mysql
sudo mysql_secure_installation
```

Create the database and a least-privilege application user:

```bash
sudo mysql <<'SQL'
CREATE DATABASE bnimonitoring CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'bnimonitoring'@'localhost' IDENTIFIED BY 'REPLACE_WITH_STRONG_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON bnimonitoring.* TO 'bnimonitoring'@'localhost';
FLUSH PRIVILEGES;
SQL
```

Allow only local MySQL connections (default on Ubuntu). Verify:

```bash
mysql -u bnimonitoring -p -e "SELECT 1" bnimonitoring
```

### 12.3 Create the service user and clone the repository

```bash
sudo useradd --system --create-home --shell /bin/bash bni
sudo mkdir -p /home/bni/app
sudo chown -R bni:bni /home/bni
sudo -u bni git clone <repository-url> /home/bni/app
cd /home/bni/app
sudo -u bni npm ci --omit=dev
```

### 12.4 Configure `.env`

```bash
sudo -u bni cp .env.example .env
sudo -u bni nano .env
```

Production minimum:

```env
NODE_ENV=production
APP_NAME=BMI Monitoring
APP_HOST=127.0.0.1
APP_PORT=3000
APP_URL=https://bmi.example.com
TRUST_PROXY=1

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=bnimonitoring
DB_USER=bnimonitoring
DB_PASSWORD=REPLACE_WITH_STRONG_PASSWORD

SESSION_SECRET=REPLACE_WITH_64_RANDOM_HEX_CHARS
SESSION_TTL_HOURS=24
COOKIE_SECURE=true
BCRYPT_ROUNDS=12

RATE_LIMIT_AUTH_MAX=10
RATE_LIMIT_API_MAX=300
RATE_LIMIT_WINDOW_MINUTES=15

LOG_LEVEL=info
LOG_DIR=./logs
LOG_TO_CONSOLE=false

SEED_ADMIN_NAME=Operations Admin
SEED_ADMIN_EMAIL=ops@example.com
SEED_ADMIN_PASSWORD=REPLACE_WITH_STRONG_PASSWORD
SEED_DEMO_EMAIL=demo@example.com
SEED_DEMO_PASSWORD=REPLACE_WITH_STRONG_PASSWORD
```

```bash
sudo chmod 600 /home/bni/app/.env
sudo chown bni:bni /home/bni/app/.env
sudo mkdir -p /home/bni/app/logs && sudo chown bni:bni /home/bni/app/logs
```

### 12.5 Migrate and seed

```bash
sudo -u bni bash -c 'cd /home/bni/app && npm run migrate && npm run seed'
```

### 12.6 Start with PM2 and enable boot startup

```bash
sudo -u bni bash -c 'cd /home/bni/app && pm2 start ecosystem.config.js --env production && pm2 save'
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u bni --hp /home/bni
```

Check:

```bash
sudo -u bni pm2 status
curl -s http://127.0.0.1:3000/health/ready
```

### 12.7 Configure Nginx as reverse proxy

```bash
sudo apt install -y nginx
sudo mkdir -p /var/www/certbot
sudo cp deployment/nginx/bnimonitoring.conf /etc/nginx/snippets/bnimonitoring.conf
sudo nano /etc/nginx/snippets/bnimonitoring.conf   # replace bmi.example.com
sudo nano /etc/nginx/nginx.conf                    # inside http { } add:
#   include /etc/nginx/snippets/bnimonitoring.conf;
```

**First TLS bootstrap.** Certificates do not exist yet, so enable an HTTP-only temporary site:

```bash
sudo tee /etc/nginx/sites-enabled/bni-bootstrap <<'NGINX'
server {
    listen 80;
    server_name bmi.example.com;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 200 "bootstrap\n"; }
}
NGINX

# Keep the full snippet out of nginx.conf until certificates exist.
sudo nginx -t && sudo systemctl reload nginx

sudo apt install -y certbot
sudo certbot certonly --webroot -w /var/www/certbot \
  -d bmi.example.com --non-interactive --agree-tos -m admin@example.com
```

Then remove the bootstrap site, add the `include` line to `nginx.conf`, and reload:

```bash
sudo rm /etc/nginx/sites-enabled/bni-bootstrap
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --dry-run
```

### 12.8 Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status verbose
```

Do **not** expose port 3000 publicly; Nginx proxies to `127.0.0.1:3000`.

### 12.9 Log management

- Application logs: `/home/bni/app/logs/app-YYYY-MM-DD.log` and `error-YYYY-MM-DD.log`
  (20 MB rotation, 14/30-day retention, gzip).
- PM2 logs: `logs/pm2-*.log`; use `pm2-logrotate`.
- Nginx logs: `/var/log/nginx/bnimonitoring.*.log` (system logrotate).
- Never log passwords, session ids, CSRF tokens or full request bodies — the logger redacts
  sensitive keys automatically.

### 12.10 Automated backups (cron)

```bash
sudo -u bni crontab -e
# 02:30 UTC daily
30 2 * * * cd /home/bni/app && ./scripts/backup.sh >> logs/backup.log 2>&1
```

Copy `backups/` off-host (e.g. `rclone`, S3, another server) — a local backup is not a disaster
recovery plan.

### 12.11 Update and rollback

Forward release:

```bash
cd /home/bni/app
sudo -u bni git fetch --all --tags
sudo -u bni git checkout v1.1.0
sudo -u bni npm ci --omit=dev
sudo -u bni npm run migrate
sudo -u bni pm2 reload ecosystem.config.js --env production
curl -fsS http://127.0.0.1:3000/health/ready
```

Rollback:

```bash
cd /home/bni/app
sudo -u bni git checkout v1.0.0
sudo -u bni npm ci --omit=dev
sudo -u bni pm2 reload ecosystem.config.js --env production
```

Migrations are forward-only. If a release made an incompatible schema change, restore the matching
backup (see §17) before rolling back the code.

Tag releases with Git so rollback targets exist:

```bash
git tag -a v1.1.0 -m "Release 1.1.0" && git push origin v1.1.0
```

---

## 13. Docker deployment

### 13.1 Configure

`docker-compose.yml` uses dedicated MySQL variables with development defaults and reads `.env` for the
session secret and other application settings.

```bash
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # SESSION_SECRET
```

Set in `.env`:

```env
SESSION_SECRET=<generated>
APP_URL=http://localhost:3000       # use https://your-domain behind a proxy
COOKIE_SECURE=false                 # true when served over HTTPS
# Optional MySQL credentials used by both containers:
MYSQL_DATABASE=bnimonitoring
MYSQL_USER=bnimonitoring
MYSQL_PASSWORD=bnimonitoring_dev_password
MYSQL_ROOT_PASSWORD=root_dev_password
```

### 13.2 Build and start

```bash
docker compose build
docker compose up -d
docker compose ps
docker compose logs -f app
```

The app container:

1. Waits for MySQL (`scripts/wait-for-db.js`).
2. Applies migrations (`scripts/migrate.js`).
3. Starts `node src/server.js` as the non-root `app` user.

Open <http://localhost:3000>. Seed initial accounts (one-off):

```bash
docker compose exec app npm run seed
# or provision a specific admin
docker compose exec app npm run create-admin -- ops@example.com "S3curePassw0rd" "Ops Admin"
```

### 13.3 Verify data persistence

```bash
docker compose exec -T db sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -e "SELECT COUNT(*) AS users FROM users;"'
docker compose down          # containers removed, named volume kept
docker compose up -d
docker compose exec -T db sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -e "SELECT COUNT(*) AS users FROM users;"'
```

The count must be unchanged. `docker compose down -v` **deletes** the `mysql_data` volume and all
data.

### 13.4 Operations

```bash
docker compose ps
docker compose logs -f
docker compose restart app
docker compose exec app node scripts/healthcheck.js
docker compose exec -T db sh -c 'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' | gzip > backups/docker-$(date -u +%Y%m%dT%H%M%SZ).sql.gz
docker compose down
```

The image is multi-stage (`node:22-alpine` deps → runtime), installs production dependencies only,
runs as `app`, exposes a Docker `HEALTHCHECK`, and keeps `logs/` in a named volume.

For production behind TLS, put Nginx on the host in front of `127.0.0.1:3000` (see §14) or add an
Nginx service and point it at `app:3000`. Set `COOKIE_SECURE=true`, `TRUST_PROXY=1` and
`APP_URL=https://…`.

---

## 14. Nginx configuration

See [`deployment/nginx/bnimonitoring.conf`](deployment/nginx/bnimonitoring.conf). Highlights:

- HTTP → HTTPS redirect except `/.well-known/acme-challenge/`.
- TLS 1.2/1.3, HSTS, no server tokens, gzip for text assets.
- `proxy_set_header Host / X-Real-IP / X-Forwarded-For / X-Forwarded-Proto`.
- Long-lived caching for `/static/`, no access logs on health endpoints.
- `limit_req` zone throttling `/login` and `/register` (10 r/m per IP, burst 5).
- `client_max_body_size 1m`; keepalive upstream.

The file is included inside the `http {}` block because `limit_req_zone` is an http-context
directive.

Test configuration changes:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## 15. SSL / HTTPS

```bash
sudo apt install -y certbot
sudo certbot certonly --webroot -w /var/www/certbot -d bmi.example.com \
  --non-interactive --agree-tos -m admin@example.com
sudo certbot renew --dry-run
```

Renewal is handled by the packaged systemd timer (`certbot.timer`). After enabling HTTPS:

- Set `APP_URL=https://bmi.example.com`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`.
- `sudo -u bni pm2 restart bni-monitoring --update-env` (or `pm2 reload ecosystem.config.js --env production`).
- Verify with `curl -I https://bmi.example.com/login` (expect HSTS and 200).

---

## 16. Testing

```bash
npm test                  # 91 tests, sequential against bnimonitoring_test
npm run test:coverage
```

Coverage includes:

- **Unit**: BMI calculation and WHO boundaries, healthy range, goal progress, validation rules,
  chart geometry, password hashing, CSRF comparison.
- **Integration (real MySQL + HTTP)**: registration, duplicate email, weak password, login,
  deactivated accounts, CSRF rejection, session rotation, logout, open-redirect prevention,
  password change and session invalidation, measurement CRUD, ownership isolation, validation,
  pagination, filters, CSV, JSON API, admin authorisation and actions, security headers, XSS
  escaping and SQL-injection attempts.

The suite requires a running MySQL instance. It creates `bnimonitoring_test` and migrates it
automatically; no production data is touched. Rate limiting is disabled under `NODE_ENV=test` so
tests remain deterministic.

---

## 17. Backup and restore

### Native / PM2

```bash
cd /home/bni/app
./scripts/backup.sh                        # backups/bnimonitoring_YYYYmmddTHHMMSSZ.sql.gz
ls -lh backups/
./scripts/restore.sh backups/bnimonitoring_20260101T023000Z.sql.gz
# non-interactive:
./scripts/restore.sh backups/bnimonitoring_20260101T023000Z.sql.gz --yes
```

`backup.sh` uses `--single-transaction` (consistent InnoDB snapshot), includes routines/triggers, and
removes dumps older than `BACKUP_RETENTION_DAYS` (default 14).

Manual equivalent:

```bash
mysqldump --single-transaction --routines --triggers --default-character-set=utf8mb4 \
  -u bnimonitoring -p bnimonitoring | gzip -9 > bnimonitoring.sql.gz
gunzip -c bnimonitoring.sql.gz | mysql -u bnimonitoring -p bnimonitoring
```

### Docker

```bash
docker compose exec -T db sh -c 'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --single-transaction "$MYSQL_DATABASE"' | gzip -9 > backup.sql.gz
gunzip -c backup.sql.gz | docker compose exec -T db sh -c 'exec mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'
```

Test restores quarterly on a staging database and verify `SELECT COUNT(*) FROM users;` and a login.

---

## 18. HTTP API

Base path: `/api/v1`. Authentication uses the same session cookie as the web UI; there are no bearer
tokens. All mutations require the CSRF token from `GET /api/v1/csrf`, sent as `X-CSRF-Token`, and a
`Content-Type: application/json` header. Cross-origin requests are rejected.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness (no auth) |
| GET | `/health/ready` | Database + migrations readiness (no auth) |
| GET | `/api/v1/csrf` | Session CSRF token |
| GET | `/api/v1/measurements` | Paginated list (`page`, `per_page`, `from`, `to`) |
| GET | `/api/v1/measurements/summary` | Chart series and aggregates |
| GET | `/api/v1/measurements/:id` | Single measurement (owner only) |
| POST | `/api/v1/measurements` | Create (`weightKg`, optional `heightCm`, `measuredAt`, `notes`) |
| PATCH/PUT | `/api/v1/measurements/:id` | Partial or full update |
| DELETE | `/api/v1/measurements/:id` | Delete |

Example:

```bash
COOKIE=$(curl -s -c - http://localhost:3000/login | awk '/bni.sid/ {print $7}')
TOKEN=$(curl -s -b "bni.sid=$COOKIE" http://localhost:3000/api/v1/csrf | jq -r .data.csrfToken)
curl -s -b "bni.sid=$COOKIE" -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $TOKEN" \
  -d '{"weightKg":78.4,"heightCm":175,"notes":"Morning"}' \
  http://localhost:3000/api/v1/measurements
```

Errors use a consistent envelope:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Please correct the highlighted fields",
  "details": { "weightKg": "Weight must be between 20 and 400" },
  "requestId": "8f0c…" } }
```

Status codes: `200`, `201`, `204`, `302` (HTML flows), `400`, `401`, `403`, `404`, `409`, `415`,
`422`, `429`, `500`, `503`.

---

## 19. Security

Implemented:

- Helmet: CSP (`default-src 'self'`, no inline scripts/styles), `X-Frame-Options`, `nosniff`,
  referrer policy, HSTS in production, no `X-Powered-By`.
- Session cookies: `HttpOnly`, `SameSite=Lax`, `Secure` in production, rotation on login,
  server-side revocation on password change.
- CSRF: per-session synchroniser token on every unsafe HTML form and API mutation.
- Passwords: bcrypt (cost 12) with automatic rehash on cost change; no plaintext anywhere.
- Rate limits on login, registration and API traffic (per IP, proxy-aware).
- Validation + normalisation for every input; EJS auto-escaping for all output.
- Parameterised queries only (`mysql2.execute`); no string-interpolated SQL.
- Ownership checks scoped by authenticated user id; admin role checks server-side.
- Same-origin API (explicit Origin rejection); no wildcard CORS headers.
- Central error handler: no stack traces in production responses; request ids for correlation.
- Winston redaction of passwords, tokens, cookies and secrets.
- Non-root container user; secrets excluded from Git and Docker build context.

Operational requirements:

- Run behind HTTPS (Nginx + Let's Encrypt) and keep `COOKIE_SECURE=true`.
- Rotate `SESSION_SECRET` on suspicion of compromise (all sessions invalidate).
- Keep dependencies patched (`npm audit`, `npm outdated`).
- Restrict MySQL to localhost and use a least-privilege user.
- Protect `/admin` accounts with strong, unique passwords.
- Review `logs/error-*.log`; alert on 5xx rates and failed readiness probes.

Dependency audit (verified: 0 vulnerabilities across production and development dependencies):

```bash
npm audit --omit=dev
npm audit
npm audit fix
```

---

## 20. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Invalid environment configuration` at boot | Missing/invalid env var | Read the listed variable; update `.env` |
| `ECONNREFUSED` / readiness 503 | MySQL down, wrong host/socket | Start MySQL; check `DB_SOCKET`, `DB_HOST`, credentials |
| `ER_BAD_DB_ERROR` on migrate | Database not created | `npm run migrate -- --create-database` or create manually |
| `Access denied for user` | Wrong grants or password | Recreate user/grants; verify with `mysql -u … -p` |
| Login succeeds but immediately signed out | `COOKIE_SECURE=true` over HTTP, or proxy headers missing | Set `COOKIE_SECURE=false` locally; set `TRUST_PROXY=1` + `X-Forwarded-Proto` behind Nginx |
| `403 session token is invalid` | Stale form after restart/session expiry | Refresh the page and resubmit |
| `429 Too many authentication attempts` | Rate limit hit | Wait for the window or raise `RATE_LIMIT_AUTH_MAX` |
| `EADDRINUSE` | Port already used | Stop the other process or change `APP_PORT` |
| PM2 keeps restarting | Startup validation or DB failure | `pm2 logs bni-monitoring --lines 200` |
| Docker app restarts, DB healthy | Migration failure / wrong credentials | `docker compose logs app`; check `MYSQL_*` values |
| Chart empty | No measurements or all invalid | Add a measurement; verify height is set |
| Emails contain no reset link | Password reset/email is intentionally out of scope | Admin resets via `create-admin`; document the process |

Health diagnostics:

```bash
curl -s http://127.0.0.1:3000/health | jq
curl -s http://127.0.0.1:3000/health/ready | jq
sudo -u bni pm2 logs bni-monitoring --lines 200
mysql -u bnimonitoring -p -e "SELECT id, applied_at FROM schema_migrations" bnimonitoring
```

---

## 21. Maintenance

- **Weekly**: review `logs/error-*.log`, `pm2 status`, disk usage (`df -h`, `du -sh logs backups`).
- **Monthly**: `npm audit --omit=dev`, `npm outdated`, restore-test a backup, review admin accounts.
- **Quarterly**: rotate credentials, test native/Docker recovery, verify certificate renewal.
- **Every release**: run `npm test`, `npm run lint`, `npm run format:check`, then tag, migrate,
  reload and verify `/health/ready`.
- **Scaling**: PM2 cluster uses shared MySQL sessions; add workers via `PM2_INSTANCES`. MySQL is the
  first bottleneck — add indexes before replicas. For multiple hosts, add a load balancer and keep
  the same MySQL/session store.

### Architectural decisions

1. **Server-side rendering with EJS** — no build pipeline, fast first paint, accessible forms; the
   chart is an SVG generated from data, so it works without JavaScript.
2. **MySQL sessions** — required for PM2 cluster mode and password-change revocation; avoids an
   extra Redis dependency for a single-region deployment.
3. **Stored BMI + category** — historical records remain stable; recalculating on read would silently
   rewrite history if formulas change.
4. **Custom validation layer** — one contract (`{ valid, errors, data }`) shared by HTML forms and
   JSON API, with no duplicated rules.
5. **UTC wall-clock storage** — deterministic across environments and timezones; the UI labels
   timestamps explicitly.
6. **Forward-only migrations** — simple, auditable, reviewable SQL; rollback is a restore, not a
   down-migration.

### Assumptions

- Adult BMI categories (WHO); no paediatric or pregnancy-specific interpretation.
- Single-tenant deployment; all members share one database.
- Email verification, password reset and email delivery are out of scope (no mail provider is
  configured). Administrators manage access via the CLI/panel.
- File uploads are not supported, so no upload validation path exists.
- The JSON API is for same-origin browser clients using session auth; it is not a public
  token-based API.
- Production traffic is HTTPS-terminated by Nginx, with one trusted proxy hop.

---

## 22. Git and contribution workflow

```bash
git checkout -b feature/measurement-filters
npm ci
npm test
npm run lint
git add -p
git commit -m "Add measurement date filters"
git push -u origin feature/measurement-filters
```

- `.gitignore` excludes `.env`, `node_modules`, logs, backups, coverage and editor artifacts.
- `package-lock.json` is committed; use `npm ci` for reproducible installs.
- Keep commits focused and messages imperative.
- Use the ESLint/Prettier configuration in the repository before opening a review.
- Migration files are immutable once applied; add a new numbered file instead of editing history.

---

## 23. Definition of done checklist

- [x] Application runs in development (`npm run dev`) and production (`src/server.js`).
- [x] MySQL connectivity, pooling and transactions verified.
- [x] Environment configuration validated; no hardcoded secrets.
- [x] PM2 configuration with cluster mode, health readiness and graceful shutdown.
- [x] Dockerfile + Compose with MySQL, volume, health checks and non-root runtime.
- [x] Native Ubuntu deployment steps including Nginx, TLS, firewall, backups and rollback.
- [x] Security controls: Helmet/CSP, CSRF, sessions, rate limits, bcrypt, parameterised SQL.
- [x] 91 automated tests passing (unit + integration + security).
- [x] Migrations and idempotent seeders.
- [x] Health endpoints and structured rotating logs.
- [x] Complete README with executable commands.
