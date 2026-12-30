# CornerGood

Geolocated discovery platform for small businesses, independent professionals and community places in Grand Lomé, Togo. Academic project (mémoire) and working prototype.

## See it in 30 seconds

https://github.com/user-attachments/assets/a4e3e710-f7f0-4ab8-a89c-b67158dd16d5

What the project is, and how a visitor uses it (about 30 s). The same video is in the repository: [docs/media/cornergood-visiteur.mp4](docs/media/cornergood-visiteur.mp4).

## Repository layout

| Path | Content |
|---|---|
| `apps/api` | REST API — NestJS, TypeScript, PostgreSQL + PostGIS |
| `apps/web` | Progressive Web App — Next.js, TypeScript, Tailwind CSS |
| `docker-compose.yml` | Local PostgreSQL + PostGIS database |
| `apps/android` | Android app for Google Play: a Trusted Web Activity that opens the web app ([deploy/README.md](deploy/README.md), *Android*) |
| `deploy/` | Production on one server: Docker images, Caddy (HTTPS), settings template, guide ([deploy/README.md](deploy/README.md)) |

The two applications live in one repository and share a single `package-lock.json` (npm workspaces). In production they run as two containers behind Caddy (`deploy/`).

The architecture as it runs today, drawn from the code: [docs/architecture.md](docs/architecture.md).

## Requirements

- Node.js 22 (see `.nvmrc`)
- Docker Desktop, for the local database

## First start

```bash
cp .env.example .env                       # then set the two passwords (see "Database roles")
cp apps/web/.env.example apps/web/.env.local
npm install
npm run db:up                              # starts PostgreSQL + PostGIS on localhost:$DB_PORT (default 5432)
npm run db:migrate                         # creates the tables and the API role
npm run db:app-role                        # lets the API role sign in with the password of DATABASE_URL
npm run db:seed                            # loads the 13 communes and the initial categories
npm run dev:api                            # http://localhost:3001/api/v1/health
npm run dev:web                            # http://localhost:3000
```

`GET /api/v1/health` answers `{"status":"ok","database":"ok"}` when the database and PostGIS answer, and `503` otherwise. It does not give the PostGIS version: the route is public.

## Database roles

The API never connects as the owner of the database. Two connections are configured in `.env`:

| Variable | Role | Used by |
|---|---|---|
| `DATABASE_URL` | `cornergood_app`: reads and writes rows only, table by table (migration `0003`) | the API, `admin:create`, `admin:recover`, `import:actors`, `geo:boundaries` |
| `DATABASE_OWNER_URL` | the owner (`POSTGRES_USER`) | `db:migrate`, `db:seed`, `db:app-role` |

`cornergood_app` cannot change the schema, truncate a table, disable a trigger, delete accounts, listings or categories, modify the territory, or touch the moderation log except to add to it. Migration `0003` creates it without a password; `npm run db:app-role` gives it the password written in `DATABASE_URL` (16 characters or more), so that password is stored only in `.env` or in the host's secrets. A new table needs its grant in its migration: a database test fails otherwise.

The API refuses to start in production when `DATABASE_URL` connects with administrative rights, and logs a warning elsewhere.

## Accounts and sessions

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `POST /auth/register` | public | Creates a **professional** account (the role cannot be chosen) and signs it in; requires `acceptTerms: true` (see *Legal pages*) |
| `POST /auth/login` | public | Signs a professional in with phone and password; one message for every failure. A team member gets the answer of a wrong password, even with the right one, and no session (ADR-101) |
| `POST /auth/team/login` | public | Team sign-in, step 1 (ADR-101): `email`, `phone`, `password`. Right: a waiting step of 10 minutes in the `cg_team_step` cookie and the two ways, half hidden (`channels`). Wrong, whatever it is: `401` « Ces informations ne permettent pas de vous connecter. » Counted per address only (ADR-102): 10 failures in an hour block the address 15 minutes, doubling up to 12 hours; the account is never blocked |
| `POST /auth/team/code` | step cookie | Step 2: `channel` `EMAIL` or `SMS`; a code of 6 digits, 10 minutes, 5 tries, in a message that starts with the secret phrase. One code, then 1, 2, 4… minutes before the next |
| `POST /auth/team/verify` | step cookie | Step 3: `code`; opens a 12-hour team session. `401 TEAM_STEP_EXPIRED` once the step is over |
| `POST /auth/logout` | public | Closes the session |
| `GET /auth/me` | session | The signed-in user |
| `DELETE /auth/me` | session + password | Deletes the account: personal data erased (see below) |
| `GET /auth/me/security-phrase` | session | When the team member chose their secret phrase (`setAt`, or `null`); never the phrase |
| `PUT /auth/me/security-phrase` | session, **team** | Chooses or changes it (ADR-100); body `phrase` (8 to 60 characters, not holding the password) and `password`; wrong passwords counted like sign-in failures; `403` for a professional |
| `GET /pro/listings`, `GET /pro/listings/:id` | session | The professional's own listings; the exact point is shown to the owner only (404 for anyone else) |
| `POST /pro/listings` | session | Creates a draft listing with its location (see *Listings* below) |
| `PATCH /pro/listings/:id` | owner | Replaces name, category, description, phone, WhatsApp, email and opening hours of a draft; a rejected listing becomes a draft again (`409` in any other status) |
| `PUT /pro/listings/:id/services` | owner | Replaces the services of a draft (see *Services, opening hours and email* below) |
| `PUT /pro/listings/:id/location` | owner | Replaces the place of a draft (body `{ location }`, the same as at creation, same checks): type, commune, point, landmark, served communes; a rejected listing becomes a draft again (`409` in any other status) |
| `POST /pro/listings/:id/submit` | owner | `DRAFT` → `PENDING` (see *Submission* below) |
| `GET /admin/…` | session, role `MODERATOR` or `ADMIN` | Moderation; `403` for a professional (see *Back-office* below) |

- Sessions live on the server (`sessions` table, ADR-021). The browser holds a random token in the `cg_session` cookie: `HttpOnly`, `SameSite=Lax`, and `Secure` when `NODE_ENV=production`. The database stores only its SHA-256. A professional's session lasts 30 days; a moderator's or an administrator's, 12 hours (ADR-040), counted from the sign-in on every request, so a professional promoted to the team does not keep a 30-day session. Signing out, deactivating the account or expiry closes it. Signing in again on a device closes the session its cookie held, and an account keeps at most 10 open sessions (the oldest are closed first). Every hour, each API instance deletes expired sessions, stale sign-in counters and SMS codes expired for a day (`MaintenanceService`).
- **Deleting an account** (`DELETE /auth/me`, page `/pro/compte`), confirmed by the password; wrong passwords are counted like sign-in failures. The row of a user cannot be deleted, since listings and the moderation log refer to it and the log is evidence. So the account keeps its row, emptied of personal data (migration `0006`): name "Compte supprimé", no phone, no email, an unusable password, inactive, `deleted_at` set; a constraint makes the database refuse a "deleted" account that keeps any of these. Its sessions, SMS codes and sign-in counters are deleted, and its listings archived, each with a line in the moderation log. The number can then open a new account. The only active administrator cannot delete their account.
- **Secret phrase of the team (ADR-100).** Each administrator or moderator chooses a phrase that will open every security message of CornerGood (sign-in code, attack alert, new sign-in): a message without it is false, and a message with it never asks for anything. Until it is chosen, `GET /auth/me` says `phrasePending: true`, the back-office sends to `/phrase-secrete`, and every team route answers `403 SECURITY_PHRASE_REQUIRED`. It is changed in « Mon compte ». The database keeps it sealed (AES-256-GCM, key derived from `OTP_SECRET`: changing that secret makes every member choose again), never in plain text; no route gives it back and no log writes it. A deleted account keeps none.
- **Team sign-in in four elements (ADR-101).** The administrator and the moderators sign in on their own page, whose address is written nowhere on the site nor here (**ADR-103:** in production, `TEAM_SIGN_IN_PATH` in `deploy/.env` sets a secret address, read by `src/proxy.ts` at each request; the folder `/equipe/connexion`, readable in this public code, then answers « 404 » like any unknown address; a malformed value is reported in `docker compose logs web` and leaves the page at its folder): e-mail, phone and password, then a code received by e-mail or SMS, chosen each time. Only a session opened this way (`sessions.team_verified`, migration `0017`) lets a team member in; the sessions the team had before `0017` are closed, a session opened with the password alone (before a promotion) no longer counts, and a reset password opens no team session (the answer is `{ done: true }`, which does not say the account is the team's). **The address of the team page is shown nowhere**: no link, `/admin` without a session leads to `/connexion`, the page is `noindex` and kept out of `robots.txt` (a public file); the team knows it. The professionals sign in as before. With `MAIL_PROVIDER=console` in production the e-mail is not offered, since that sender writes to the logs; the logs never show the phrase (`logText`). **Last resort**, when neither the e-mail nor the SMS arrives: start the sign-in on the site, run `ADMIN_PHONE=… npm run admin:code` on the server, then type the printed code under « J'ai déjà un code ». **Limits and alerts (ADR-102).** A failure on the team page counts against its address (10 an hour, then 15 minutes of block, doubling up to 12 hours) and, without ever blocking it, against the team account it aimed at, found by phone or e-mail; a team number tried on `/connexion` counts too. From the fifth failure in 24 hours, the member receives by e-mail an alert opened by their phrase, one an hour at most. After each team sign-in, an e-mail « Nouvelle connexion » with the phrase, the date and the time of Lomé. These messages ask nothing and hold no link. **Before deploying:** every team account needs its e-mail in « Mon compte », or it can no longer sign in.
- Phone numbers are stored in international format; `90 12 34 56` is read as `+22890123456`.
- **Sign-in limits** (table `auth_throttle`, shared by every API instance). Checked before the password, so a blocked client costs no hashing; the answer is `429` with `Retry-After` and "Trop de tentatives. Réessayez dans N minutes."

  | Key | Allowed | Then |
  |---|---|---|
  | Phone number (account or not) | 5 failures in 24 h | blocked 1, 2, 4… minutes, up to 1 h; a successful sign-in clears it |
  | Address, sign-in | 30 failures in 1 h | blocked 1, 2, 4… minutes, up to 30 min |
  | Address, sign-up | 10 attempts in 1 h | blocked 5, 10, 20… minutes, up to 1 h |

  The address limits are generous because mobile operators put many customers behind one address. IPv6 addresses count by `/64` network.
- **Requests from another site** (`apps/api/src/security/same-origin-json.ts`). Every `POST`, `PUT`, `PATCH` or `DELETE` must send its body as JSON (`415` otherwise: an HTML form cannot; the photo upload is the one exception and requires the `Origin`), and a browser request must come from `WEB_ORIGIN` (`403` when its `Origin` is another site or `Sec-Fetch-Site` says `cross-site`). This stops a third-party page from signing a visitor into another account (login CSRF) or acting in their name. Requests without these headers do not come from a browser and carry no visitor's cookies.
- **Security headers.** The API (`apps/api/src/security/security-headers.ts`) sends `nosniff`, `X-Frame-Options: DENY`, a CSP that allows nothing (`default-src 'none'; frame-ancestors 'none'`), `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, plus HSTS in production, and no `X-Powered-By`. The web app (`apps/web/src/lib/security-headers.ts`, applied in `next.config.ts`) sends a CSP with `frame-ancestors 'none'` (no page can be shown in another site's frame), sources limited to its own origin, `nosniff`, `Permissions-Policy` (position and camera for this site only), and HSTS and `upgrade-insecure-requests` in production. Its CSP keeps `'unsafe-inline'` for scripts, the Next.js variant without nonces, so pages stay static and cacheable; nonces are possible later at the cost of rendering every page on each request. The only other host is the map tile server (`NEXT_PUBLIC_MAP_TILES_URL`), in `img-src` and `connect-src`.
- **Codes by SMS** (table `otp_codes`). `POST /auth/otp` sends a 6-digit code to a Togolese number (`+228` only), for one of two purposes:
  - `LOGIN_UNLOCK`: a number blocked after too many failures signs in with its password **and** the code, without waiting; whoever only knows the number can no longer lock its owner out;
  - `PASSWORD_RESET`: `POST /auth/password-reset` with the code sets a new password, closes every other session and signs in.

  A code is valid 10 minutes, for 5 tries, once; a new code replaces the previous one. Only an HMAC of the code is stored, keyed with `OTP_SECRET`. The answer to `/auth/otp` is the same whether the number has an account or not, and does not wait for the SMS. Requests are limited, since every SMS costs money: one per number, then 1, 2, 4… minutes before the next, up to 1 h; 10 per address and per hour. Wrong codes are counted per address too.
- **Code given by an administrator** (ADR-037, beside the SMS). For a professional who cannot receive the SMS, the administrator checks who is calling, then creates a `PASSWORD_RESET` code with `POST /admin/password-reset-codes` (body `phone`, administrator only) or from `/admin`. The code is shown once and is valid 1 hour; the person enters it on `/mot-de-passe-oublie` ("J'ai déjà un code"). Only active professional accounts are served: staff accounts use `admin:recover`. The API logs who issued a code for which number, never the code.
- **`SMS_PROVIDER`** chooses who sends the SMS (`apps/api/src/sms/sms.module.ts`):
  - `console` (development) writes the SMS, code included, in the API logs; the API refuses to start with it in production.
  - `africasms` (ADR-082, in place of Brevo and eSMS Africa, too dear) sends through [AfricaSMS](https://africasms.com/docs), one HTTPS call per SMS (`POST /api/v3/sms/send`), given up after 10 seconds. It needs `AFRICASMS_API_KEY` (the key id and its secret, `key_id:key_secret`) and `AFRICASMS_SENDER` (`CornerGood` by default, 1 to 11 letters, digits or spaces, approved by AfricaSMS first). An SMS the provider does not accept (refusal, or `accepted` at 0) is an error. The API logs the provider's batch id, never the number or the text.
  - Another provider means a class implementing `SmsSender` and its name in `SMS_PROVIDERS`.
- **Team alerts** (ADR-082, `apps/api/src/alerts`). When a professional sends a listing for validation, proposes a change to a published one or asks to delete it, the administrators are told; when a visitor reports a listing, the whole team (administrators and moderators). Each one gets an e-mail at the address of their account (set in « Mon compte », `PUT /auth/me/email`), and an SMS at most once an hour, which counts what waits for them. The alerts leave once the change is saved; a provider that fails is logged (member id only) and undoes nothing. `MAIL_PROVIDER` chooses who sends the e-mails: `console` writes them in the API logs, `resend` sends them through [Resend](https://resend.com/docs/api-reference/emails/send-email) with `RESEND_API_KEY` (`re_…`) and `MAIL_FROM`. The tests always use `console` for both.
- **`TRUST_PROXY`** names the proxies allowed to give the visitor's address (`X-Forwarded-For`): `loopback` by default, for the web app on the same machine. In production it must list **every** proxy in front of the API (the web app's server and any load balancer, as addresses or subnets); otherwise all visitors share the proxy's address and one person could block everyone. `true` is refused, since anyone could then forge their address.
- The browser calls the API through the web app (`/api/v1/*` is forwarded to `API_URL`, see `apps/web/next.config.ts`), so the cookie belongs to the web app's own origin. The web app's `proxy.ts` sends visitors without a cookie from `/pro` and `/admin` to `/connexion`; the pages then ask the API who is signed in. The API decides access in every case.

## Listings and locations (S3)

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `GET /communes` | public, kept 24 h | The 13 communes, to choose one from a list (ADR-044) |
| `GET /communes/locate?lat=&lng=` | public, not cached | The commune whose official boundary covers the point (`inside`); else the nearest within 50 m, for a GPS fix just outside Grand Lomé (`nearby`); else `null` |
| `GET /categories?entityType=BUSINESS\|COMMUNITY` | public, kept 24 h | Active categories of one kind of listing, in two levels: each has `parentId`, `null` at the first level |
| `GET /services?category=reparation` | public, kept 24 h | Active services of one category, by name (for a subcategory, those of its parent) |

The three lists are sent with `Cache-Control: public, max-age=86400` and an `ETag` (contract §8): a phone keeps them a day, then gets a `304` without the body if nothing changed. The header is set only on success, never on an error.

A listing is created as a **draft** from `/pro/fiches/nouvelle`, in three ways:

| Type | Position | Shown to the public |
|---|---|---|
| `FIXED`: "Je suis devant mon activité" | required: the phone's GPS position with its accuracy, or a pin placed by hand | exact point |
| `HOME_BASED`: "Je travaille à domicile" | optional | never the exact point: about 550 m (ADR-046, `public_locations`) |
| `MOBILE`: "Je me déplace" | none | the communes it serves |

A fixed place is always checked on a map before it is saved (ADR-041): MapLibre, loaded only there, with the tiles of `NEXT_PUBLIC_MAP_TILES_URL` (OpenStreetMap's by default: fine for a prototype, not for heavy traffic) and the commune borders. The pin can be dragged, or placed without any GPS; it is then saved as `MANUAL_PIN`, without an accuracy. The tile server sees the area displayed, so no map is shown for a home.

The commune found from the position is only proposed: the person confirms or changes it in the list (ADR-044). The API refuses a point more than 1 km from Grand Lomé, a category of the other kind of listing, and more than 20 unpublished listings per account. Phone and description may wait: they are required at submission (ADR-045).

## Submission (S4)

`POST /pro/listings/:id/submit` first checks the listing and answers `422 SUBMISSION_INCOMPLETE` with one message per missing `field`: a description; for an activity, a phone **or** WhatsApp number (a community place may have none, ADR-045); a usable location; a category still active. The change to `PENDING` and the `SUBMIT` line of the log are one transaction, under a lock: a double tap submits once. Under review, neither the listing nor its photos can change. The page `/pro/fiches/:id` saves what is on the screen before it sends it.

## Photos (S4)

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `POST /pro/listings/:id/media` | owner | Adds one photo (`multipart/form-data`, field `file`): JPEG, PNG or WebP, 5 MB and 6 photos per listing at most (ADR-040) |
| `GET /pro/listings/:id/media`, `GET …/media/:mediaId` | owner | The photos and their status; one photo, never cached |
| `DELETE /pro/listings/:id/media/:mediaId` | owner | Deletes a photo and its file; the next one becomes the cover |

- **No position leaves with a photo** (ADR-041). The phone draws the photo again (1280 px, WebP), so its EXIF is never sent; the server decodes and encodes it again with `sharp`, which keeps the pixels only, and checks the result before storing it.
- The type is read from the content, not from the name. An image that decodes to more than 25 million pixels is refused.
- Every photo starts `PENDING`; **no public route serves photos yet**. Photos change only while the listing is a draft or rejected (`409` otherwise).
- Files are kept behind the `MediaStorage` interface (ADR-029): the folder `MEDIA_DIR` in the prototype (`var/media`, ignored by Git), to back up with the database.
- 20 uploads per account and per hour, then `429`. Deleting an account deletes the photos of all its listings, files included.
- This route is the only one that accepts something else than JSON; it then requires the `Origin` of the web app.

## Back-office (S4)

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `GET /admin/moderation` | moderator, administrator | Listings `PENDING`, the oldest submission first, with the number of photos to check |
| `GET /admin/listings/:id` | moderator, administrator | Everything needed to decide: private data and exact point, owner, photos, moderation log |
| `PATCH /admin/listings/:id/position` | **administrator** | Puts the fixed place of a `PUBLISHED` or `SUSPENDED` listing at `lat`, `lng` (ADR-098), public at once, in the commune the point falls in; body also `addressHint` and `reason` (1 to 500 characters), else `422 REASON_REQUIRED`; `400` outside Grand Lomé; `409` for a home, a mobile activity, another status or a change waiting |
| `POST /admin/listings/:id/approve` | **administrator** | `PENDING` → `PUBLISHED`, sets `published_at` |
| `POST /admin/listings/:id/reject` | **administrator** | `PENDING` → `REJECTED`; body `reason` (1 to 500 characters), else `422 REASON_REQUIRED` |
| `POST /admin/listings/:id/escalate` | **moderator** | Hands what waits (a new listing, a change, a deletion) to the administrator (UC24, ADR-083); body `note` (1 to 500 characters), else `422 NOTE_REQUIRED`; `409` when nothing waits or it was already handed over |
| `POST /admin/listings/:id/archive` | **administrator** | `PUBLISHED`, `SUSPENDED` or `REJECTED` → `ARCHIVED`, for good (ADR-087): off the site and the professional's list, photos deleted, a waiting change cancelled; body `reason` (1 to 500 characters), else `422 REASON_REQUIRED`; `409` for a draft, a listing waiting for a decision or one already archived |
| `GET /admin/media/:id` | moderator, administrator | One photo, never cached |
| `POST /admin/media/:id/approve`, `…/reject` | moderator, administrator | A photo becomes `APPROVED`, or `REJECTED` with its `reason` |

- Only the administrator publishes or rejects a listing (ADR-010); a moderator checks the photos (ADR-039).
- Each decision changes the status and writes its line in `moderation_log` in one transaction, under a row lock: a second decision, or a late one, answers `409 INVALID_STATE`.
- Photo decisions are logged too (`APPROVE_MEDIA`, `REJECT_MEDIA`, migration 0008). The line keeps the id of the photo without a foreign key, so the decision stays after the professional deletes a refused photo.
- Photos are decided only on a listing sent for validation or published: a draft is the professional's work in progress.
- The professional reads the reason on `/pro/fiches/:id` (`rejection` in `GET /pro/listings/:id`, `rejectionReason` for a photo) until the listing is sent again, corrects it (details, photos, or the place with "Modifier le lieu"), and sends it again.
- Screens: `/admin/moderation` (queue) and `/admin/fiches/:id` (decision page: "Publier", "Rejeter avec motif", photos one by one, history).
- The administrator archives a listing closed for good, a duplicate or an abusive one from its decision page (« Archiver la fiche », a reason, a confirmation). Unlike a suspension it cannot be undone; the page then shows « Fiche archivée » with the date, who and why, and the log keeps everything (ADR-087).
- The administrator corrects a wrong position from the « Lieu » panel (« Corriger la position », ADR-098): coordinates pasted latitude first (`6.157323, 1.233431` or `6.157323/1.233431`), or the pin moved on the map, with a note the professional reads. The history keeps an `EDIT` line. A home or a mobile activity says itself where it is.
- A moderator in doubt hands the listing to the administrator with a note (ADR-083). The status does not change: an `ESCALATE` line goes in `moderation_log`, the administrator is told by e-mail and SMS (team alerts), the queue shows « Transmise par … » and the decision page shows the note. A new submission by the professional starts again from zero.
- The menus (ADR-093): « Tableau de bord », « Fiches à examiner » and « Mon compte » in the top bar, the other sections in a menu on the left (`apps/web/src/app/admin/admin-nav.tsx`). On a computer it can be reduced to its icons, remembered in that browser; on a phone a button opens it over the page.

## Catalogue (UC12)

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `GET /admin/catalogue` | moderator, administrator | Categories, subcategories and services, switched off ones too, with the number of published, suspended or pending listings using each |
| `POST /admin/catalogue/categories` | **administrator** | A category (body `name`, `applicableTo`) or a subcategory (body `name`, `parentId`); two levels only |
| `PATCH /admin/catalogue/categories/:id` | **administrator** | Renames it (`name`) or switches it off or on (`isActive`) |
| `POST /admin/catalogue/categories/:id/move` | **administrator** | Swaps it with its neighbour (`direction`: `up` or `down`) |
| `POST /admin/catalogue/categories/:id/services` | **administrator** | A service of a first-level category (body `name`) |
| `PATCH /admin/catalogue/services/:id` | **administrator** | Renames it or switches it off or on |

- Nothing is deleted, so old listings keep their words (ADR-083). The slug is made from the name at creation and never changes, so links keep working after a rename.
- Two entries of the same place cannot have the same name (`409 NAME_TAKEN`, accents and case ignored). An entry used by published, suspended or pending listings cannot be switched off (`409 IN_USE`, with `count`); and a suspended listing whose category is off cannot go back online until its category is corrected (`409 CATEGORY_INACTIVE`, ADR-097).
- Every change answers with the whole catalogue. The public site may take up to an hour to show it (the web server keeps the categories, browsers keep `/categories` a day).
- Screen: `/admin/catalogue`, read-only for moderators.

## Public page of a listing

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `GET /listings/:slug` | public, cached 60 s | A published listing as anyone sees it (ADR-060); `404` for any other status, even when the address is known |
| `GET /listings/:slug/photos/:id` | public, cached 60 s | An approved photo of a published listing; `404` for a photo pending or refused |

- Read from the view `public_locations` only (ADR-046): the exact point of a fixed place, the centre of a sector of about 550 m for a home, no point for a mobile activity. Never the owner.
- Only approved photos (ADR-019); a listing may be published while some photos await a decision, which then stay hidden (ADR-054).
- 60 seconds of cache (ADR-022): a suspended listing disappears quickly. This replaces the API's `no-store` on these two routes only.
- The web page is `/fiches/:slug`, the address to share: "Appeler" (`tel:`), "WhatsApp" (`wa.me`, with a first message), a map with the pin or the sector, "Itinéraire" for a fixed place. The owner reaches it from `/pro/fiches/:id` once published, the back-office from `/admin/fiches/:id`.

## Services, opening hours and email

- **Categories in two levels** (ADR-065, **provisional**):
  - the first level stays the answer lists of the Kobo questionnaires, so that survey and listings compare;
  - under it, `npm run db:seed` creates 165 subcategories (`apps/api/src/database/seed-data/subcategories.ts`), from Google Business Profile and Go Africa Online, translated and adapted to Lomé, then completed from the 39 actors of the field survey (2026-12-09: piscine, articles de sport, transport en commun);
  - a listing picks a subcategory, or the category alone ("Restauration (autre)");
  - its services are those of the first-level category;
  - a search by category takes in its subcategories;
  - the search and the professionals' forms choose them in two steps, in a panel rising from the bottom (`components/category-sheet.tsx`): the first-level categories with their drawings, then the subcategories of the one tapped; the category alone comes first in a search ("Toute la catégorie …"), last in a form ("… (autre)").
- **Catalogue** (ADR-006, ADR-024): `npm run db:seed` creates a **provisional** starter catalogue, 99 services, 2 to 14 per first-level category (`apps/api/src/database/seed-data/services.ts`), to check against the field survey. Like categories, a service is only created when missing, so the administrators' later edits stay.
- **Services of a listing**: `PUT /pro/listings/:id/services` with `{ services: [{ serviceId, details? }] }` replaces the whole list. Rules:
  - only active services of the listing's own category;
  - 15 services at most, each once;
  - `details` of 300 characters at most ("écrans Tecno et Infinix").

  Changing the category drops the services of the old one. A service missing from the catalogue goes in the description.
- **Opening hours**, in `PATCH /pro/listings/:id`. For each day: closed (`[]`) or one or two ranges, as in `{ "mon": [["08:00","12:00"],["14:00","18:00"]], "sun": [] }`. A day left out is not said. Times are Lomé time, `"24:00"` for midnight; ranges must end after they start and not overlap.
- **Email**: optional, stored in lowercase.
- All three show on the public page (`/fiches/:slug`) and on the owner's page. Editing goes through the same rules as the other details: draft or rejected only, and a rejected listing becomes a draft again.

## Reports

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `POST /listings/:slug/reports` | public, 5 per hour per address | Body `reason` (`WRONG_INFO`, `CLOSED`, `WRONG_LOCATION`, `DUPLICATE`, `INAPPROPRIATE`, `OTHER`), `description` (1 to 1000 characters), `reporterContact?` (120 at most). `201 { id }`; `404` unless the listing is published |
| `GET /admin/reports?status=` | moderator, administrator | Open reports first, then in review, then closed |
| `GET /admin/reports/:id` | moderator, administrator | The report with the private contact, and the listing it is about |
| `POST /admin/reports/:id/take` | moderator, administrator | `OPEN` → `IN_REVIEW`, assigned to the caller |
| `POST /admin/reports/:id/resolve`, `…/dismiss` | moderator, administrator | → `RESOLVED` or `DISMISSED`; body `note` (1 to 1000 characters), else `422 NOTE_REQUIRED` |

- Anyone may report, without an account (ADR-017). The contact is optional and never public; the hourly maintenance erases it once the report is 12 months old (ADR-031), the report itself stays.
- A report on a `VERIFIED` listing makes it `VERIFICATION_PENDING` in the same transaction (ADR-018).
- Handling a report never changes the listing: a correction or a suspension goes through its own action.
- Every change of a report is made under a row lock: a second take or close answers `409 INVALID_STATE`. Migration 0009 adds `resolution_note`, required to close a report, and requires a handler once it is taken.
- Screens: "Signaler une erreur sur cette fiche" on `/fiches/:slug`; `/admin/signalements` (filters by status) and `/admin/signalements/:id` ("Prendre en charge", "Résolu", "Classé").

## Legal pages

ADR-031 (loi n° 2019-014). Three public pages, in French (the version that applies; an English visitor is told so), linked from the bottom of the home page, the sign-up form and `/pro/compte`:

| Page | Says |
|---|---|
| `/mentions-legales` | Who publishes and hosts the site, licences, how to report an error |
| `/confidentialite` | What is collected, why, who sees it, the providers (host, AfricaSMS, Resend, Cloudflare, OpenStreetMap), how long, the rights and the IPDCP |
| `/conditions` | The rules for an account and a listing, the team's checks, the law that applies |

- **Consent.** Sign-up has a required box. `POST /auth/register` refuses anything but `acceptTerms: true` (`400`, field `acceptTerms`) and stores when and which version was accepted (`users.terms_accepted_at`, `terms_version`, migration 0012). The version is a date: `TERMS_VERSION` in `apps/api/src/auth/account-input.ts` and `LEGAL_VERSION` in `apps/web/src/lib/legal.ts`, kept equal by a test. Change both when the text changes in substance.
- **Consent after sign-in (ADR-089).** A professional who has not accepted the version in force (an account created by the team, or one that accepted an older version) has `termsPending: true` in `GET /auth/me`. The site sends them from `/pro` to `/accepter-les-conditions`, and the API refuses their role-guarded routes (`403 TERMS_REQUIRED`) until `POST /auth/me/terms` receives `acceptTerms: true`; sign-out and account deletion stay open. Team members are never held. Changing `TERMS_VERSION` therefore asks every professional again.
- **Durations.** The privacy page states what the code does; change them together (the list is at the top of `apps/web/src/app/confidentialite/page.tsx`).
- **Publisher.** The repository is public, so the publisher's identity is read on the server from `LEGAL_PUBLISHER_NAME`, `LEGAL_PUBLISHER_ADDRESS`, `LEGAL_CONTACT_EMAIL`, `LEGAL_CONTACT_PHONE` and `LEGAL_HOSTING` (`deploy/.env` in production, `apps/web/.env.local` in development). Empty, the pages say the details will be given at launch: **fill them before going live**, and declare the processing to the IPDCP.

## Search and home page

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `GET /search` | public, 60 per minute per address, cached 60 s | Published listings, ranked; `{ data, meta: { page, limit, total } }` |

- **Parameters** (contract §4.1), at least one besides the page, else `400`:
  - `q`: 2 to 80 characters;
  - `category`, `service`, `commune`: slugs;
  - `entityType`;
  - `lat` and `lng` together, with `radius` (100 to 20000 m, default 3000);
  - `bbox` = `minLng,minLat,maxLng,maxLat`;
  - `page` (1 to 50) and `limit` (1 to 50, default 20);
  - filters, not criteria: `open=now` (open at this moment, by the opening hours, in Lomé time) and `sort=distance` (nearest first, needs `lat` and `lng`; mobile activities last).
- **Each result** also gives `openNow` (`true`, `false`, or `null` when today's hours are unknown) and `category.parentSlug` (the first-level category of a subcategory, for its drawing).
- **Words**: each word of `q` must be in the name, the category or an active service of the listing, without accents or case ("ecran" finds "Remplacement d'écran"). Short words such as "de" or "la" are dropped. Migration 0010 adds `search_fold()`, the SQL side of this folding.
- **Places**: a fixed place is found within the radius of its point; a home by its sector centre or its commune; a mobile activity by the communes it serves (RM-023). `bbox` keeps only listings with a point.
- **Score** (ADR-015, ADR-064): `0.40 × category + 0.30 × service + 0.20 × proximity + 0.10 × completeness`, computed in SQL before paging; ties go by `id`. Proximity is `1 − distance / radius`, or `0.5` for a mobile activity serving the place. Completeness counts a quarter each for an approved photo (not the image imported for the icon), opening hours, a service and a second contact. The weights are in `apps/api/src/search/search.service.ts`.
- **What is read**: only what the public may see: `public_locations`, active services, approved photos. With a position, the answer is cached `private`, not `public`.
- **Screens** (ADR-066, "one icon = one action"):
  - `/` (home): the logo, a large search field that suggests activities with their drawings as soon as two letters are typed, "Autour de moi" (the position, then the nearest first) with a commune list for those without GPS, the categories as picture cards, "À découvrir" (6 activities, the most complete first), the map, and the professionals' corner. A three-picture welcome shows once per phone (`localStorage`), skippable;
  - `/recherche`: the full form (activity, commune, "Service" list once an activity is chosen), the filters "Ouvert maintenant" and "Le plus proche" as buttons that stay pressed, Liste / Carte, and the results as cards: photo or category drawing, name, category, place and distance, "Ouvert" / "Fermé", a "Voir" button. Without a search, the category cards;
  - `/recherche?…&vue=carte`: the same search on a map. It asks `/search` with the visible area (`bbox`, the best 50) each time the map stops moving, without the position or the page. A fixed place shows the drawing of its category, a home its sector of about 550 m, and tapping one opens its card with "Voir la fiche". Mobile activities have no point and stay in the list. The map opens only when chosen: the tile server sees the area displayed;
  - `/fiches/{slug}`: large squares Appeler, WhatsApp, Où ?, Horaires, Photos, Partager (the phone's share sheet, or the address copied), and "Ouvert · ferme à 18 h", worked out in the browser so that a copy kept offline tells the truth of the moment.
  - A bar at the bottom of these pages: Accueil, Explorer, Carte, Profil (the professionals' space; visitors need no account).
- **Position**: rounded to about 110 m in the address bar.
- **Who asks the API**: the browser fetches the results through the `/api/v1` rewrite, so the API limits each visitor, not the web server.

## Sensitivity analysis of the score (ADR-034)

Do the results depend much on the exact weights of the score? `npm run eval:sensitivity` (in `apps/api`) runs the reference queries of H4 again with other weights and compares their first five results with those of the weights in use.

- **Weights compared**: those in use (0.40 / 0.30 / 0.20 / 0.10), then each criterion up and down by 0.10, the three others keeping their proportions so that the total stays 1; then equal weights (0.25 each) and the score without proximity. The public search always keeps the weights in use.
- **Measures**, for each set: the share of the first five results also found with the weights in use (whatever their order), how often the first result is the same, and how often the first five come in the same order. With judgments, the Precision@5 of each set too (ADR-016).
- **Files** (`apps/api/evaluation`):
  - `reference-queries.json`: the 20 queries of H4, each with its position (`lat`, `lng`, or `null`), radius and need; the positions are filled in after the survey. The back-office page **Évaluation H4** lists the same file (`GET /admin/evaluation/queries`, team only, read at each call, ADR-086): a click on a query fills in its words, position and radius, and shows the need to judge.
  - `judgments.json`, once the results are judged: for each query, the slugs of the relevant listings (model: `judgments.example.json`). Without it, only the stability is measured.
  - `results/sensibilite-<date>.md` (the report, in French, for the dissertation) and `.csv` (one line per set and query, for a spreadsheet). Made from a local database, they are not committed.
- It only reads the database of `DATABASE_URL`; run it on a database that holds the real published listings, as the H4 protocol asks. Other files: `-- --queries <file> --judgments <file> --out <folder>`.

## Technical measures (ADR-085)

The three technical tests of the dissertation (section 4.3.4). Each value is reported with the conditions it was measured in, next to a published landmark, never as passed or failed (ADR-035).

- **Search response time**: `npm run eval:performance` (in `apps/api`). It empties `cornergood_test`, migrates and seeds it, fills it with 1,000 then 10,000 fictitious listings (`src/evaluation/synthetic-listings.ts`, same seed, same listings), and times 300 searches per volume, called directly in the API process: the 20 reference queries of H4, each as often without a position as with one near a commune centre. Landmark: Nielsen (1993), 0.1 s feels instant, 1 s keeps the flow of thought. It refuses any database whose name does not end in `_test`.
- **Weight and load of the pages**: `npm run eval:pages` (in `apps/web`). Playwright starts the test API (200 fictitious listings) and the production build of the site (port 3200, built into `.next-perf`), then loads the home page, a search, a listing and the map, 3 times each in a new browser (a first visit), on a simulated Pixel 7 with a CPU 4 times slower, through two networks: "3G lente" (400 kbit/s, 400 ms) and "4G lente" (1.6 Mbit/s down, 750 kbit/s up, 150 ms, Lighthouse's mobile network). It reports the median weight, number of requests, FCP, LCP and full load. Landmarks: web.dev's Core Web Vitals (FCP good ≤ 1.8 s, poor > 3 s; LCP good ≤ 2.5 s, poor > 4 s); no landmark for the weight. The map tiles come from OpenStreetMap, so this measure needs the internet.
- **Install and offline use on an entry-level Android phone**: by hand, with the sheet `apps/web/evaluation/fiche-test-android.md` (one copy per phone).
- Reports, in French for the dissertation (`.md`) and for a spreadsheet (`.csv`): `apps/api/evaluation/results/performance-recherche-<date>` and `apps/web/evaluation/results/performance-pages-<date>`. Made on one machine, they are not committed.
- Both commands use `cornergood_test`, like the database and browser tests: never two of them at the same time.
- The fictitious listings take their ids from the seed too, so two runs on two versions of the code see the same listings in the same order: compare them only on the same seed.

## Optimisations (ADR-088)

Measured before and after with the two commands above, on the same seed.

- **No JIT compilation in the API** (`apps/api/src/database/database.module.ts`): each new connection of the pool sends `SET jit = off`. A search with a position is costed high by the planner, so PostgreSQL compiled it, about 120 ms each time for a query that runs in less.
- **Services matched once per search** (`apps/api/src/search/search.service.ts`): the ids of the services whose name matches are read once (`ARRAY(SELECT …)`), instead of folding every service name again for each listing.
- **"À découvrir" read by the server** (`apps/web/src/lib/discover.ts`, kept 60 s): the home page arrives with its listings, the first photo loads first (`fetchpriority="high"`) and the others wait their turn (`loading="lazy"`). At most one search a minute from the site's server, whatever the number of visits.
- Not done, kept as leads: a trigram index (`pg_trgm`, a migration) for the words without a position, smaller photos for the cards, the results page still read by the browser (it keeps its offline copy).

## Anonymous measure of use (ADR-104)

- **Off until the IPDCP declaration names it.** `USAGE_TRACKING=on` in `.env` (`deploy/.env` in production, then `docker compose up -d api`) turns it on; `off`, the default, records nothing. Both answers stay the same (`204`), so a visitor's phone never knows.
- **What is counted** (tables `usage_events` and `usage_query_weeks`, migration `0018`), with the day only, never an account, an internet address, a position or a time:
  - a **search** for something (page 1, not a move of the map), recorded by the API after its answer: the words in lowercase with **digits masked** (`#`, so a phone number never stays), the category, the commune, the number of results;
  - a **contact** tapped on a listing (call, WhatsApp, directions, website): `POST /api/v1/events` with the slug and the way; the API keeps the listing, its first-level category and its commune, and keeps nothing for a listing that is not published;
  - one **visit** a week per phone (`apps/web/src/app/visit-counter.tsx`, public pages only): whether it came the week before (the phone keeps the Monday of its last visit, `cornergood-visit-week`, nothing else) and where it comes from: `?src=qr` (a poster or a sticker), `?src=partage` (a link sent with the Share button, by any app: the site cannot tell which, ADR-105, migration `0019`) or a search engine, by its name only. Once read, `?src=` leaves the address bar, so a page shared on is not counted again as coming from the poster.
- **`POST /events` takes a closed list of fields** (`apps/api/src/usage/usage-input.ts`): any other field is refused (`400`). 600 a hour per address.
- **The site's own lists are not searches** (ADR-105): « À découvrir » and « D'autres acteurs près d'ici » ask the API with `X-CornerGood-Usage: skip`, so they are not counted.
- **The words fade after 90 days** (`QUERY_TEXT_DAYS`): an hourly task adds them to their weekly totals, then erases them from the events. The privacy page reads the same number (a test checks it).
- **The team sees totals only**, on `/admin/statistiques/usage` (`GET /admin/statistics/usage?weeks=4|12|52`, moderators and administrator): searches, those with no result and their words (the actors to recruit), contacts by way, category and commune, visitors coming back, where they come from.
- Changing it changed the privacy page, so the conditions moved to version `2026-12-13`: each professional accepts them again once (ADR-089).

## « Cette semaine » (ADR-106)

- **One page a week for the whole of Grand Lomé**, Monday to Sunday, at `/cette-semaine`: up to 5 published listings to discover (each with an optional word), up to 5 news items that always name and link their source, an optional introduction, and the **newcomers**, the listings published in the last 7 days (computed, never typed).
- **Only the administrator writes and publishes it**, in the back-office under « Cette semaine » (`/admin/semaine`, any week by its Monday). A week not published never shows; a listing no longer published drops out by itself. Migration `0020`.
- **Visitors find it** through a light block at the top of the home page (text only, left out when the week has nothing), a dot on « Accueil » from Friday to Sunday, and a « Partager sur WhatsApp » button (`?src=partage`, ADR-105).
- Not yet: notifications.

## On-duty pharmacies

| Route (`/api/v1`) | Access | Effect |
|---|---|---|
| `GET /pharmacies/on-duty` | public, cached 60 s | `{ status: "ok", from, to, pharmacies }`, or `{ status: "unavailable" }` (no list for today) or `{ status: "off" }` (no keys) |
| `GET /pharmacies/photos/:id` | public, cached one day | the front of a pharmacy, as WebP |

- **Source**: the [Kondjigbale Pharma API](https://documenter.getpostman.com/view/754150/2sAYJ7hKmw), credited on the page `/pharmacies-de-garde`. The home page shows a row of 8, photos first, whenever there is a list for today.
- **Keys**: the five `KONDJIGBALE_…` settings of `.env` (`deploy/.env` in production), all or none. Only the API server reads them.
- **Privacy**: no visitor's data reaches Kondjigbale. The "client" its API requires is CornerGood itself, and the distances are worked out in the visitor's phone.
- **Calls**: one every 6 hours at most, whatever the number of visits, and one every 5 minutes after a failure. The list is kept in memory and served through an outage, but **only on the days it covers**: never last week's pharmacies.
- **Data checks** (`apps/api/src/pharmacies/kondjigbale.client.ts`): only the prefectures of Golfe and Agoè-Nyivé; a point at 0,0 or outside Grand Lomé is dropped, and the page then offers a map search by name and address; unreadable phone numbers are left out.
- **Photos**: read by our API after the list, decoded and encoded again (640 px, no metadata) and kept in memory. The source's stand-in logo and unreadable files are left out: the page then shows the pharmacy sign. The visitor's phone never calls the source.
- **Offline**: the page is kept 24 hours on the phone, without the photos, and says so once its week has ended.

## Search engines

- **`/sitemap.xml`** lists the home page, `/recherche`, `/inscription` and every published listing (`/fiches/{slug}`, with the date it last changed), from `GET /listings` of the API (slug and date only, published listings only, cached one hour). If the API cannot answer, the public pages are still listed.
- **`/robots.txt`** lets engines in, keeps them out of the accounts, the back-office and the API (`/admin`, `/pro`, `/api/`, `/connexion`, `/mot-de-passe-oublie`, `/compte-supprime`, `/hors-ligne`), and names the sitemap.
- **Each listing page** (ADR-105) gives Google one address (`canonical`, without `?src=`), its schema.org `LocalBusiness` data in JSON-LD (`apps/web/src/lib/listing-seo.ts`: name, phone, commune, hours, links, and for a fixed place only, its point and address hint; an activity at home gives its commune and the communes it serves), and its cover photo for the preview of a shared link. At its foot, « Découvrez d'autres acteurs près d'ici »: the same activity in the commune first, then the commune's other activities (`lib/nearby.ts`, kept 5 minutes).
- **Stickers** (ADR-105): « Autocollant à imprimer » on a published listing of the back-office prints, for an actor's shop front, a QR code to `/fiches/<slug>?src=qr`, above all for an actor without an account. A professional's own poster and the team's A5 poster (`/installer?src=qr`) carry `?src=qr` too; the address printed under the code stays plain.
- Both use `SITE_URL`, the public address, read on request (`apps/web/src/lib/seo.ts`); production sets it from `DOMAIN` (`deploy/compose.yml`).

## Visual identity

- **Look** (redesign of 2026-11-30, after a travel-app reference): warm light background `#F7F3EF`, white cards with generous rounding and very soft shadows, large rounded fields and buttons, a floating navigation bar with the current item in an orange pill, sections with a `Tout voir` link, sideways rows (categories, `À découvrir`, photos) and large cards with the image on top. The shared styles are in `apps/web/src/app/globals.css` (`card`, `field`, `btn-primary`, `btn-secondary`, `notice-error`, `notice-success`); every screen uses them, the pro space and the back-office included. Secondary text is `--muted` `#6B5B52` (5.9:1), never faded text. System fonts still: no font download.
- **Listing page**: "Bienvenue chez" and the name, the category and the open state, a large photo or the category drawing, the action squares, "Situé à", the description cut after 220 characters ("Lire la suite"), the map, the first 5 services ("Voir les N services"), the hours, the other photos.

- **Drawings** (`apps/web/src/components/category-art.tsx`): one original drawing per first-level category (cream disc, orange shapes, thick brown outline); a subcategory shows its category's, an unknown category the shop. The same drawing is used on the home page, in the results, on a listing and as a map marker. A test checks that every seeded category has its own.
- **Icons** (`components/icon.tsx`): the actions (call, WhatsApp, search, share…), drawn for CornerGood on a 24-unit grid, in the colour of the text around them. No icon library.
- **Words** of these screens: `apps/web/src/lib/ui-text.ts`, French only for now; English and Ewe will be objects of the same shape.
- Ratings and prices are not shown: they are outside the MVP (ADR-002, ADR-025).

Logo and palette proposed on 2026-11-29. The colours are in `apps/web/src/lib/brand.ts` and, for the pages, in `globals.css`; a test checks that the two agree.

| Colour | Value | Used for |
|---|---|---|
| Logo orange (`brand`) | `#F97316` | Logo, icons, app bar, light backgrounds, map fills. Never text: 2.8:1 on white |
| Dark orange (`accent`) | `#C2410C` | Buttons (white text), links, map markers: 5.2:1 on white, above the 4.5:1 WCAG asks for text |
| Brown (`brown`) | `#542B1C` | Headings (`h1`, `h2`): 12:1 |

## Language and themes

Both are chosen in **Réglages / Settings**, at the top of the home page and of the inner pages (ADR-067, proposed).

- **Language**: French (default) or English. The choice is a cookie, `cornergood-lang`, kept a year. The server reads it (`apps/web/src/lib/lang.ts`) and writes the page in that language; components drawn in the browser get it through `LangProvider` and `useUi()`. All the words are in `apps/web/src/lib/ui-text.ts`, one object per language with the same keys (a test checks it); Ewe will be one more object.
  - Translated: what a visitor sees: the home page, search, map, listing page, report form, first-visit welcome, offline banner, and the names of the 19 first-level categories. Times, distances and dates follow the language (`14 h 30` / `14:30`, `1,2 km` / `1.2 km`).
  - In French only, by decision (2026-11-30): the professionals' space and the back-office, used by the professionals and the team in Lomé. Also in French: the messages of the API (ADR-056), and the names of subcategories and services, which are data.
  - The offline page is written in both languages, since it is kept once for every visit. A page kept offline stays in the language it was seen in.
- **Theme**: light, dark, or system (the phone's setting, the default). Kept on the phone (`localStorage`, `apps/web/src/lib/theme.ts`) and applied by a small script in `<head>` before the page is drawn, so a dark choice never flashes light.
  - The dark theme is soft: a warm near-black `#191512` (never pure black), a cream text `#ECE3DB` (never pure white), a toned-down orange `#E8955C` with dark text on its buttons, light map tiles dimmed to 80 %.
  - Every colour is a variable of `globals.css` (`--muted`, `--on-accent`, `--ok`, `--danger`, `--warn`, `--cream`, `--deep`…), with a value per theme; the screens use no fixed colour. `globals.test.ts` computes the contrast of every text on its background in both themes: 4.5:1 at least, and the brown lines of the drawings 3:1 on their disc, which stays light.
  - The logo, whose letters are brown, sits on a light plate in the dark theme.

## Voice search

ADR-068. A microphone button sits beside both search fields (home page, search page) where the browser can listen: Chrome, Edge and Safari; Firefox shows no button.

- One phrase per tap, in the language of the site (`fr-FR` or `en-US`). The phrase fills the field and the search starts, the other criteria kept. Tapping again stops it, without any message.
- While listening, the page says so and warns that the voice is turned into text by the browser's own service (Google's servers on Chrome). CornerGood never receives the sound, only the words.
- The reasons it can fail are explained in plain words: microphone refused, nothing heard, no connection.
- The microphone is allowed for this site only (`Permissions-Policy: microphone=(self)`).
- Code: `apps/web/src/lib/voice.ts` (the browser API, no library) and `components/voice-search.tsx`; the tests use a stand-in recognition (`lib/fake-recognition.ts`).
- **Ewe** is not offered: no browser recognises it. A later study: an Ewe model on a server of ours (Meta's MMS fine-tuned on Google's WAXAL data, about 31 % of words wrong, non-commercial licence), with an Ewe word list for the categories.

## Installing on a phone

- **Manifest**: `apps/web/src/app/manifest.ts`, served at `/manifest.webmanifest`. It opens the app full screen (`standalone`) on the home page, which needs no sign-in, with the orange of the logo.
- **Installing (ADR-091)**: the site offers it. On a phone, a card on the home page and on a listing's page opens the browser's own window (Chrome, through `beforeinstallprompt`, kept by a small script in `<head>`), or leads to `/installer`, which shows the gestures for Android or iPhone (Safari has no such window). Closed, the card stays away for 30 days; it never shows in the installed app nor on a computer. This card is the only offer on the home page; `/installer` is also where the team's poster leads. Installing needs HTTPS, except on `localhost`.
- **Posters (ADR-091)**: to print, with a QR code and the address in full. The team's one (`/admin/affiche`, « Affiche » in the back-office) leads to `/installer`: a fixed A5 PDF file (ADR-099), in `apps/web/public/affiches`, drawn again with `node scripts/make-poster.mjs` (in `apps/web`, on Windows for its font) when the text, the logo or the home page changes. A professional's one (« Mon affiche avec QR code » on a published listing) leads to the listing. Its code is drawn by our server (`apps/web/src/lib/qr.ts`, package `qrcode-generator`): no outside service. It holds the address of `SITE_URL`, so **print it from the online site**, never from a local one. A listing's address does not change once published, so a printed poster stays valid.
- **Icons**: the logo's symbol (the pin with the shop), made by `apps/web/scripts/make-icons.mjs` from `apps/web/brand/cornergood-logo.webp`: 192 and 512 px on a transparent background, a 512 px maskable icon on white that Android crops to its own shape, a 180 px icon for iPhone, and a 16/32/48 px favicon. The script also makes `public/brand/logo.webp`, the whole logo shown on the home page (480 px wide, about 40 kB). It uses sharp, which Next.js installs. After changing the logo, run `node scripts/make-icons.mjs` in `apps/web`. The tests check the sizes, the transparency, and that the maskable pin stays inside the part Android keeps.

## Offline mode

`apps/web/public/sw.js`, a service worker started by every page in production only (ADR-022, contract §8). It is a plain script with no build step; `src/app/service-worker.test.ts` runs it against an in-memory Cache API.

| Requests | Strategy |
|---|---|
| `/_next/static/…` (names carry a hash) | Cache first |
| `/api/v1/categories`, `/communes`, `/services`, icons, `manifest.webmanifest`, `/data/…` | The kept copy at once, refreshed behind |
| Pages `/`, `/recherche`, `/fiches/…`; `/api/v1/search`; `/api/v1/listings/{slug}` and its photos | Network first; the copy if the network fails, answers a 5xx, or takes more than 6 s. A copy older than 24 h is deleted, never shown. A `404` or `410` deletes the copy at once (a suspended listing) |
| Everything else: `/pro`, `/admin`, sign-in pages, `/api/v1/auth`, `/pro`, `/admin`, `/communes/locate`, any `POST`, other sites (map tiles) | Not handled, never stored. Offline, a page shows `/hors-ligne` ("Pas de connexion") at the address asked for |

- **Date of a copy**: a page or search result served from a copy says "Hors ligne : page enregistrée le 28/11 à 14:05", in Lomé time. The worker marks each copy with an `x-cornergood-saved-at` header.
- **API answers marked `no-store` are never stored.** Public pages are chosen by address, because Next.js sends `no-store` on every page rendered per request. They hold no personal data: the public pages never show who is signed in.
- **Limits**: 200 static files, 40 reference answers and 80 pages or results; the oldest go first. The map needs the network, since its tiles are not kept (OpenStreetMap's tile policy forbids bulk copies).
- **New version**: change `VERSION` in `sw.js` and the old caches are deleted when the new worker starts. `/sw.js` is served with `no-cache`, so phones check it on every visit.
- **Development**: `npm run dev` registers no worker, and removes one left by a production run on the same address.

## Useful commands

| Command | Effect |
|---|---|
| `npm run lint` | Lint both applications |
| `npm test` | Unit tests: API (Jest) and web app (Vitest: `proxy.ts`, `lib/`, the sign-in and account-deletion forms) |
| `npm run test:e2e` | API end-to-end tests (no database needed yet) |
| `npm run test:db` | Schema tests against a real database: set `TEST_DATABASE_URL` to a **dedicated, empty** database, because its `public` schema is wiped. The tests refuse to run unless the database name ends in `_test` and differs from `DATABASE_URL`. Skipped without `TEST_DATABASE_URL`, except in CI where it fails |
| `npm run build` | Production build of both applications |
| `npm run db:migrate` | Apply pending migrations (`apps/api/src/database/migrations`) |
| `npm run db:migrate:down` | Revert the last migration (development only: refused when `NODE_ENV=production`; in production, fix with a new migration) |
| `npm run db:app-role` | Let the API role sign in with the password of `DATABASE_URL`; run again to change it |
| `npm run db:seed` | Load reference data; safe to run several times. Communes are updated; categories are only added when missing, so edits made by administrators are kept |
| `npm run geo:boundaries -- <pdf>` | Regenerate the commune boundaries from the ministry's GeoPDF (see *Data sources*); needs `DATABASE_URL` for PostGIS |
| `npm run admin:create` | Create the first administrator (see below); refused once an administrator exists |
| `npm run admin:recover` | Restore the administrator account when no administrator can sign in (see below) |
| `npm run admin:code` | Print a team sign-in code for `ADMIN_PHONE` when neither the e-mail nor the SMS arrives (ADR-101) |
| `npm run import:actors -- prepare\|run\|sheet\|recatalogue …` | Import the actors of the field survey, with their accounts (see *Field survey import*) |
| `npm run db:down` | Stop the database (data is kept in a Docker volume) |

To create the test database once Docker is running:

```bash
docker compose exec db createdb -U cornergood cornergood_test
# then, in .env or your shell:
# TEST_DATABASE_URL=postgres://cornergood:<owner password>@localhost:$DB_PORT/cornergood_test
```

The tests connect as the owner, to rebuild the schema, and run the API itself as `cornergood_app`.

## First administrator

Public sign-up only creates professional accounts, and only an administrator can create another one (ADR-047). The first administrator is created once, from the command line, after `npm run db:migrate`:

1. Set `ADMIN_FULL_NAME`, `ADMIN_PHONE` (written as at sign-up: `90 12 34 56` or `+22890123456`) and optionally `ADMIN_EMAIL`, in `.env` or in your shell.
2. Run `npm run admin:create` in an interactive terminal, and type the password twice when asked (12 characters or more). It is not shown on screen, and is stored only as a scrypt hash: it never goes into a file or the shell history.

The command refuses to run when `ADMIN_PASSWORD` is set, when an administrator already exists, or when the phone or email belongs to another account.

### When no administrator can sign in any more

If the only administrator was deactivated, has forgotten their password, or has no e-mail on their account (the team page asks for it, ADR-101), restore that account from the server instead of editing the database by hand:

1. Set `ADMIN_PHONE` to the phone of the administrator account, in `.env` or in your shell. To set its e-mail too, add `ADMIN_EMAIL`.
2. Run `npm run admin:recover` in an interactive terminal and type the new password twice.

The account is reactivated, gets the new password (and the e-mail, when `ADMIN_EMAIL` is set), and all its sessions are closed. Without `ADMIN_EMAIL`, the e-mail stays; an account left without one gets a warning, since the team page refuses it. The command refuses when the e-mail belongs to another account, when another administrator is still active (that administrator does it from the application), when the account is not an administrator, or when `ADMIN_PASSWORD` is set. It needs access to the server and its database, so keep that access as restricted as the database itself.

## Field survey import (ADR-090)

The actors met during the field survey become listings verified by the visit, with a professional account at their mobile number. They agreed to be listed during the survey (ADR-012); the account holder accepts the conditions of use at their first sign-in (ADR-089). The data (`entreprises.json`: one actor each, with its category, services, description, numbers, position, hours and photo file names), the photos, the passwords and the report stay **off the repository**: they hold personal data.

1. `npm run import:actors -- prepare --data entreprises.json --credentials comptes.json` chooses one password per account (12 characters in groups of 4, without the characters read alike), with no database. Run again, it keeps them.
2. `npm run import:actors -- run --data entreprises.json --photos <folder> --credentials comptes.json --report rapport.json --admin <phone of an administrator>` writes to the database of `DATABASE_URL` and the photos to `MEDIA_DIR`, one transaction per actor: the account (no consent yet), the listing `PUBLISHED` and `VERIFIED`, its position read by the team (`position_source = ADMIN`), its services, its photos cleaned like an upload and approved (the first is the cover), and in the history the creation, the approval and the verification by visit, by that administrator. A community place, or an actor without a mobile number, gets no account: the listing stays in the administrator's hands (ADR-012). A business without any number cannot be published (`submitted_listing_is_complete`): it waits as a draft in the administrator's pro space, to complete and publish. Run again, it skips what is there; a number that already has an account is never given a listing; a failed actor leaves nothing behind.
3. `npm run import:actors -- sheet --data entreprises.json --credentials comptes.json --report rapport.json --site https://<domain> --out comptes.xlsx` writes the accounts document: one row per account, with the link of its listing and a message ready to send. It holds passwords: delete it once the messages are sent.
4. After the catalogue grew (ADR-063, ADR-065: `npm run db:seed` adds only what is missing), correct the subcategories and services in `entreprises.json`, then `npm run import:actors -- recatalogue --data entreprises.json --report recatalogue.json --admin <phone of the administrator of step 2>`. It changes the subcategory and the services of an imported listing, with one `EDIT` line in its history, only when nobody else can have changed it: managed by the team, or whose professional has not yet accepted the conditions (ADR-089). Otherwise it reports `OWNER_ACTIVE` and leaves it. The status, the photos and the rest stay. Run again, it reports `UNCHANGED`.

In production, copy the folder to the server and run step 2 in the API image, with the folder mounted (see `deploy/README.md`).

## Database conventions

- Migrations are plain SQL inside Kysely migration files, numbered `0001_…`, `0002_…`. A merged migration is never edited: a change goes into a new migration.
- Closed lists are `text` columns with a `CHECK`, not PostgreSQL `ENUM` types, so values can be changed later.
- Single-row business rules (location types, a reason for every rejection, one primary location, one pending revision) are enforced by constraints as well as by the API.
- `moderation_log` is append-only: a trigger rejects any update or deletion, and the API role is only granted `SELECT` and `INSERT` on it.
- Coordinates are `geography(Point, 4326)`; remember that `ST_MakePoint` takes the **longitude first**.
- **Public pages read locations from the view `public_locations`, never from `locations`** (ADR-046, migration `0007`). The view only shows published listings and never the exact point of an `APPROXIMATE` location, such as a home: that point is snapped to a grid of about 550 m. The table keeps the exact point for the owner and the moderators.

## Rules

- Never commit `.env` files: this repository is public.
- Code, identifiers and comments in English; product text in French.
- Design decisions are recorded in the project's decision register (ADR-001 to ADR-047), kept outside this repository. The code cites them by number.

## Data sources

| Data | Source | Licence |
|---|---|---|
| Names of the 13 communes | Law n° 2017-008 of 29 June 2017 creating the communes | Public |
| Boundaries of the 13 communes | MATDCL, map *Communes du Grand Lomé* (25 April 2019), GeoPDF distributed by [pS-Eau](https://www.pseau.org/outils/ouvrages/tg_matdcl_communes_du_grand_lome_2019.pdf), layer `Limites_Commune__GrandLome` | Official publication, no licence stated: credit the ministry |

The boundaries are the vector polygons of the ministry's GeoPDF, converted to WGS 84 by `npm run geo:boundaries -- <path to the PDF>` (see `apps/api/src/database/geodata`). The web app draws a lighter copy, `apps/web/public/data/communes.geojson` (48 KB, 13 KB gzipped, against 137 KB), made by `npm run geo:web` with a topological simplification: neighbours keep exactly the same border, and borders move by 23 m at most. Locating a point stays on the server, on the full boundaries. The script refuses any file other than the reviewed edition (checked by SHA-256). The PDF names the communes without numbering them: the number of each commune was checked against citypopulation.de for all 13 communes and is documented in `seed-data/territory.ts`; the decree that sets the chief towns remains the primary source to find. **Any map that shows these boundaries must credit "MATDCL, 2019".**

### The visitor on the map (ADR-096)

« Me situer », on the map of `/recherche`, shows the visitor as a blue dot with a circle of uncertainty, follows them, and brings the map there. Each card then tells how far the place is, in a straight line (about, for a home). When the browser has already allowed the position, the dot shows by itself and the view does not move. The exact position stays in the phone: the distances are worked out there, and the map is centred on a position rounded to about 110 m, so the area asked of the server does not give it away.

### OpenStreetMap places (ADR-094)

Zoomed in (level 15 and above), the map of `/recherche` shows the places OpenStreetMap already knows as small white circles, under the listings: name, kind, « Itinéraire », and an invitation to create the listing. They are not listings: not checked, never in the search nor in the H4 evaluation. A published listing hides the place of a similar name within 80 m, whatever the search; a home, whose exact place is never public (ADR-046), hides it in its whole sector; a listing without a position, wherever the same words name a place (`apps/web/src/lib/osm-places.ts`). The map reads the listings once from `GET /api/v1/search/places` (name and public position); without that answer, no place is drawn.

The site keeps its own copy, `apps/web/public/data/osm-places.json` (named places of the 13 communes, about 360 KB, 137 KB gzipped, fetched only when a visitor zooms in), so no other service learns which area is looked at. Phone numbers are left out. To refresh it, now and then: `npm run geo:places` (one request to overpass-api.de), then commit the file. Data © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): the file is a derived database, published under the same licence. **Any page that shows it must credit OpenStreetMap.**

[![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/codingtaker/cornergood?utm_source=readme&utm_medium=badge)

## Licence

MIT (code). Data keeps the licence of its source, listed above.
