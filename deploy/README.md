# Deploying CornerGood on one server

Four containers, started by `deploy/compose.yml`:

| Container | Role | Reachable from the Internet |
|---|---|---|
| `caddy` | HTTPS (Let's Encrypt certificates, renewed by itself), forwards everything to `web` | yes, ports 80 and 443 |
| `web` | Next.js; forwards `/api/v1` to `api` | no |
| `api` | NestJS | no |
| `db` | PostgreSQL 16 + PostGIS | no |

Data lives in Docker volumes: `db-data` (database), `media` (photos), `caddy-data` (certificates). `backup.sh` copies the first two off the server (*Backups* below).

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
/opt/cornergood/deploy/update.sh
```

It fetches `main`, builds the images, backs up (once backups are set up), migrates, restarts the containers and waits for the API to answer `/health`. GitHub Actions runs the same script after each push to `main` whose CI passed (below).

## Automatic updates from GitHub

`.github/workflows/deploy.yml` connects to the server over SSH once CI has passed on `main`. Its key may run `update.sh` and nothing else.

1. On your computer, a key for GitHub only, without passphrase (GitHub cannot type one):
   `ssh-keygen -t ed25519 -N "" -C "github-deploy" -f github-deploy`
2. On the server, append to `/home/deploy/.ssh/authorized_keys` one line: the options, then the content of `github-deploy.pub`:
   `command="/opt/cornergood/deploy/update.sh",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty ssh-ed25519 AAAA… github-deploy`
3. On GitHub, *Settings > Environments*, create `production`; in it, three secrets:
   - `DEPLOY_HOST`: the server's IPv4 address;
   - `DEPLOY_SSH_KEY`: the whole content of `github-deploy` (the private key);
   - `DEPLOY_KNOWN_HOSTS`: the output of `ssh-keyscan -t ed25519 SERVER_IPV4`, checked against the server's own `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`.
4. Still on GitHub, *Settings > Secrets and variables > Actions > Variables*: a repository variable `DEPLOY_ENABLED` set to `true`. Until it exists, the workflow does nothing.
5. Delete `github-deploy` and `github-deploy.pub` from your computer.

A deployment shows in the repository's *Actions* tab. If it fails, the server keeps running the previous containers.

## Backups

`backup.sh` dumps the database (`pg_dump`), archives the photos, and sends both, encrypted, to Cloudflare R2 with restic. It keeps 7 daily, 4 weekly and 6 monthly copies, and on Sundays reads part of them back.

1. Cloudflare R2: a bucket `cornergood-backups`; an R2 API token with *Object Read & Write* on that bucket only.
2. On the server: `cp backup.env.example backup.env && chmod 600 backup.env`, then fill it in. **Keep `RESTIC_PASSWORD` outside the server too**: without it, nobody can read the backups.
3. A first run by hand: `./backup.sh`.
4. Every night at 02:30 (server time), with `crontab -e`:
   `30 2 * * * /opt/cornergood/deploy/backup.sh >> /home/deploy/backup.log 2>&1`

**Prove that a backup restores**, once now and then every month: `./restore-check.sh`. It loads the latest backup into a throwaway database, away from production, and prints what came back (accounts, listings, photos, communes, migrations): compare with production.

To restore production itself (after a disaster), ask for help first: it replaces the live data.

## Monitoring

UptimeRobot (free) checks the site every 5 minutes and emails when it stops answering:

- an *HTTP(s)* monitor on `https://DOMAIN/api/v1/health` (the API and its database);
- an *HTTP(s)* monitor on `https://DOMAIN` (the web app and Caddy).

Also worth reading now and then: `tail /home/deploy/backup.log`, and `df -h /` (free disk space).

## Everyday commands

| What | Command (in `deploy/`) |
|---|---|
| State of the containers | `docker compose ps` |
| Logs of the API, live | `docker compose logs -f api` |
| Restart the API (after changing `.env`) | `docker compose up -d api` |
| Lost administrator password | `docker compose run --rm api npm run admin:recover` |
| Stop everything (data kept) | `docker compose down` |

Never run `docker compose down -v`: `-v` deletes the volumes, so the database and the photos.

## Importing the field survey actors (ADR-090)

Prepared on a workstation (main README, *Field survey import*, steps 1 and 3): a folder with `entreprises.json`, `comptes.json` (the passwords) and the photos in `photos/`. On the server, after a backup (`/opt/cornergood/deploy/backup.sh`):

```bash
# From the workstation: copy the folder, readable by the deploy user only.
scp -r Donnees-reelles deploy@<server>:/home/deploy/cornergood-import
# On the server, in deploy/: the API image runs as "node" (uid 1000), which writes the report.
sudo chown -R 1000:1000 /home/deploy/cornergood-import && sudo chmod -R go-rwx /home/deploy/cornergood-import
docker compose run --rm -v /home/deploy/cornergood-import:/import api \
  npm run import:actors -- run --data /import/entreprises.json --photos /import/photos \
  --credentials /import/comptes.json --report /import/rapport.json --admin '+228XXXXXXXX'
```

`--admin` is the number of an administrator account, author of the listings and of their history. Bring `rapport.json` back to the workstation for the accounts document (step 3), then delete the folder from the server: it holds passwords.

After the catalogue grew (main README, *Field survey import*, step 4): `docker compose run --rm api npm run db:seed` adds the new subcategories and services; then, with the corrected `entreprises.json` copied to the folder as above:

```bash
docker compose run --rm -v /home/deploy/cornergood-import:/import api \
  npm run import:actors -- recatalogue --data /import/entreprises.json \
  --report /import/recatalogue.json --admin '+228XXXXXXXX'
```

## Settings

`deploy/.env.example` lists them, with how to make each secret. Three need care:

- `TRUST_PROXY=172.30.0.0/24` names Caddy and the web app, on the internal network of `compose.yml`. The sign-in limits count each visitor by address; with another value, every visitor would share Caddy's.
- `NEXT_PUBLIC_MAP_TILES_URL` is read when the `web` image is built: change it, then `docker compose up -d --build web`.
- `AFRICASMS_SENDER` must be approved by AfricaSMS before it sends anything, and the account needs credit. `MAIL_FROM` must belong to a domain verified on Resend: with `onboarding@resend.dev`, Resend delivers only to the Resend account's own address.
