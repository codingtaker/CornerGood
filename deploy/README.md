# Deploying CornerGood on one server

Four containers, started by `deploy/compose.yml`:

| Container | Role | Reachable from the Internet |
|---|---|---|
| `caddy` | HTTPS (Let's Encrypt certificates, renewed by itself), forwards everything to `web` | yes, ports 80 and 443 |
| `web` | Next.js; forwards `/api/v1` to `api` | no |
| `api` | NestJS | no |
| `db` | PostgreSQL 16 + PostGIS | no |

Data lives in Docker volumes: `db-data` (database), `media` (photos), `caddy-data` (certificates). Back up the first two (phase 4).

Requirements: a Linux server (Ubuntu 24.04, 2 CPU, 4 GB of memory or more) with Docker, and a domain whose `A` records (`@` and `www`) point to the server's IPv4 address.

**No `AAAA` (IPv6) record.** Docker relays IPv6 visitors through its own proxy, so the API would see them all with one address (the network's gateway), and the sign-in limits would block them together. IPv6 phones still reach the site over IPv4.

## First installation

On the server:

```sh
# 1. Firewall: SSH, HTTP, HTTPS only.
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443 && sudo ufw enable

# 2. The code.
sudo git clone https://github.com/codingtaker/CornerGood.git /opt/cornergood
sudo chown -R "$USER" /opt/cornergood
cd /opt/cornergood/deploy

# 3. The settings: copy, then fill in every empty value.
cp .env.example .env
chmod 600 .env
openssl rand -hex 32   # one run per secret: POSTGRES_PASSWORD, the app role's password, OTP_SECRET
nano .env

# 4. The database, its schema, the API role and the reference data.
docker compose up -d db
docker compose run --rm api npm run db:migrate
docker compose run --rm api npm run db:app-role
docker compose run --rm api npm run db:seed

# 5. The first administrator (the password is typed at the prompt, ADR-047).
docker compose run --rm -e ADMIN_FULL_NAME="..." -e ADMIN_PHONE="+228..." api npm run admin:create

# 6. Everything else.
docker compose up -d --build
```

Then check:

- `https://DOMAIN` shows the home page, with a valid padlock;
- `https://DOMAIN/api/v1/health` answers `{"status":"ok",...}`;
- `docker compose ps` lists four containers `running` (`db` `healthy`).

The API refuses to start with a missing or unsafe setting (README of the repository, *Accounts and sessions*): read why with `docker compose logs api`.

## Updating

```sh
cd /opt/cornergood
git pull
cd deploy
docker compose build
docker compose run --rm api npm run db:migrate
docker compose up -d
```

## Everyday commands

| What | Command (in `deploy/`) |
|---|---|
| State of the containers | `docker compose ps` |
| Logs of the API, live | `docker compose logs -f api` |
| Restart the API (after changing `.env`) | `docker compose up -d api` |
| Lost administrator password | `docker compose run --rm api npm run admin:recover` |
| Stop everything (data kept) | `docker compose down` |

Never run `docker compose down -v`: `-v` deletes the volumes, so the database and the photos.

## Settings

`deploy/.env.example` lists them, with how to make each secret. Three need care:

- `TRUST_PROXY=172.30.0.0/24` names Caddy and the web app, on the internal network of `compose.yml`. The sign-in limits count each visitor by address; with another value, every visitor would share Caddy's.
- `NEXT_PUBLIC_MAP_TILES_URL` is read when the `web` image is built: change it, then `docker compose up -d --build web`.
- `BREVO_API_KEY`: Brevo blocks calls from unknown addresses. Authorise the server's address in Brevo (*Security > Authorised IPs*).
