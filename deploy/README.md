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

`.github/workflows/deploy.yml` connects to the server over SSH once CI has passed on `main`. Its key may run `update.sh` and nothing else. When the server does not answer (`Connection timed out`, exit code 255), it tries again up to 3 times, a minute apart; a failure of `update.sh` itself is never retried. `update.sh` runs one at a time (`flock` on `/tmp/cornergood-update.lock`): a second run waits for the first, 30 minutes at most. If all 3 tries fail, re-run the job from the Actions tab.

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
| Lost administrator password, or no e-mail on the account | `docker compose run --rm -e ADMIN_PHONE=90123456 -e ADMIN_EMAIL=you@example.org api npm run admin:recover` (`ADMIN_EMAIL` optional) |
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

## Android (Google Play, internal testing)

The Android app (ADR-092) is a Trusted Web Activity: it opens `https://cornergoodtg.com` full screen in the phone's Chrome. An update of the site therefore reaches the app at once; a new version goes to Google Play only when its name, icon, colours or Android target change.

- `apps/android/twa-manifest.json`: package `com.cornergoodtg.app` (**permanent** once sent to Google Play), name, colours, icons, version.
- `apps/android/build.ps1`: generates the Android project with Bubblewrap, compiles it and signs it (Windows, with Android Studio installed). Everything it makes goes to `apps/android/build/`, ignored by Git.
- `/.well-known/assetlinks.json`: the site names the app back. Without the right fingerprint there, the app works but shows an address bar.

### 1. Google Play developer account

On <https://play.google.com/console/signup>: a personal account, 25 USD once, an identity document. Google also asks to confirm a real phone (Android 10 or later) with the *Play Console* mobile app. Start early: Google gives no maximum delay for the identity check.

### 2. The signing key, once

In PowerShell, on your computer. `keytool` asks for a password (choose it, at least 6 characters) and your name; the key stays **outside the repository**:

```powershell
New-Item -ItemType Directory -Force "$HOME\cornergood-android"
```

```powershell
& "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -keystore "$HOME\cornergood-android\upload.keystore" -alias cornergood -keyalg RSA -keysize 4096 -validity 10000
```

Copy `upload.keystore` to a second place (USB key, private drive) and keep its password in a password manager. Never commit it, never send it. This is the *upload* key: Google Play signs what testers receive with its own key, so a lost upload key can be replaced from the Play Console.

### 3. Build the bundle

From the repository root; `jarsigner` asks for the key's password:

```powershell
powershell -ExecutionPolicy Bypass -File apps\android\build.ps1
```

The result is `apps/android/build/cornergood.aab`. The first run downloads about 450 MB (Bubblewrap, Gradle, Android platform 36, libraries). To check the compilation without a key, add `-SkipSigning`.

**For each new upload**, first raise `appVersionCode` (2, 3, …) in `twa-manifest.json`, and `appVersion` if you wish: Google Play refuses a code already used.

### 4. Create the app and the internal test

In the Play Console:

1. *Create app*: CornerGood, French, app, free.
2. *Test and release > Testing > Internal testing*, tab *Testers*: create an e-mail list with the testers' Google account addresses (100 at most).
3. Same page, *Create new release*: accept Play App Signing with a key **generated by Google**, drop `cornergood.aab`, then confirm until the release is published.
4. Copy the testers' link and send it to them. Each one opens it on the phone with the listed Google account, accepts, then installs CornerGood from Google Play.

Internal testing can start before the store listing is complete. The first link can take several hours to work, so publish well before the first session. The rule of 12 testers for 14 days concerns access to *production*, not internal testing.

### 5. The two fingerprints

- Google's: in the Play Console, the *Play app signing* page (under *Protected with Play*), *App signing key*, line SHA-256. **This is the one testers' phones check.**
- Yours, for a build installed by hand, line SHA256 of:

```powershell
& "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore "$HOME\cornergood-android\upload.keystore" -alias cornergood
```

On the server, in `deploy/.env`, both on one line, separated by a comma (they are public, not secrets):

```sh
ANDROID_CERT_SHA256=AA:BB:…,CC:DD:…
```

Then, in `deploy/`, restart the web app. No rebuild is needed: the value is read on each request.

```sh
docker compose up -d web
```

### 6. Check

1. <https://cornergoodtg.com/.well-known/assetlinks.json> shows the package and both fingerprints, not `[]`. A malformed one is left out and reported in `docker compose logs web`.
2. Google reads it too: on <https://developers.google.com/digital-asset-links/tools/generator>, enter the site, the package `com.cornergoodtg.app` and the fingerprint, then test the statement.
3. On the phone, open CornerGood: no address bar. If it is still there, the phone may have kept an earlier answer: uninstall the app, then install it again. The phone needs Chrome, or another browser that supports Trusted Web Activities.

## Settings

`deploy/.env.example` lists them, with how to make each secret. Three need care:

- `TRUST_PROXY=172.30.0.0/24` names Caddy and the web app, on the internal network of `compose.yml`. The sign-in limits count each visitor by address; with another value, every visitor would share Caddy's.
- `NEXT_PUBLIC_MAP_TILES_URL` is read when the `web` image is built: change it, then `docker compose up -d --build web`.
- `AFRICASMS_SENDER` must be approved by AfricaSMS before it sends anything, and the account needs credit. `MAIL_FROM` must belong to a domain verified on Resend: with `onboarding@resend.dev`, Resend delivers only to the Resend account's own address.
