# Architecture

Two views of CornerGood as it runs today, drawn from the code (not generated).
GitHub renders the diagrams; update them when a module, route group or service
is added or removed.

## 1. How the pieces run

The browser never reaches the API or the database directly: every page and every
`/api/v1` call goes through Caddy, then the web app. Only the map tiles come
straight from OpenStreetMap.

```mermaid
flowchart LR
  visitor(["Visitor"])
  pro(["Professional"])
  team(["Team<br/>admin · moderators"])

  subgraph device["Phone or computer"]
    browser["Browser · installable PWA<br/>service worker, offline pages"]
    android["Android app<br/>Trusted Web Activity"]
  end

  subgraph server["One server · Docker Compose (deploy/)"]
    caddy["Caddy<br/>HTTPS, compression"]
    web["web · Next.js<br/>apps/web"]
    api["api · NestJS<br/>apps/api"]
    db[("PostgreSQL + PostGIS<br/>db")]
    media[("Photos<br/>media volume")]
  end

  tiles["OpenStreetMap<br/>map tiles"]
  resend["Resend<br/>e-mail"]
  sms["Koonexia<br/>SMS, WhatsApp"]
  kondjigbale["Kondjigbale<br/>on-duty pharmacies"]

  visitor --> browser
  pro --> browser
  team --> browser
  android -. opens .-> browser
  browser -- "HTTPS: pages and /api/v1" --> caddy
  browser -- "tiles" --> tiles
  caddy --> web
  web -- "server pages + /api/v1 rewrite" --> api
  api --> db
  api --> media
  api -- "codes, alerts" --> resend
  api -- "codes" --> sms
  api -- "list of the week" --> kondjigbale
```

Every night `deploy/backup.sh` copies the database and the photos off the
server, encrypted (restic, Cloudflare R2); `deploy/restore-check.sh` proves the
latest copy restores in a throwaway container.

## 2. What the API is made of

Each box is a folder of `apps/api/src`. Role names are those of `@Roles`; a
route without a role is public.

```mermaid
flowchart LR
  visitor(["Visitor"])
  pro(["Professional"])
  team(["Admin · Moderator"])

  subgraph public["Public, no account"]
    search["search<br/>results and map places"]
    publicl["public<br/>published listings, their page and photos"]
    territory["territory<br/>communes, categories, services"]
    weeklyp["weekly<br/>« Cette semaine »"]
    pharmacies["pharmacies<br/>on duty this week (Kondjigbale)"]
    reportp["reports<br/>report a listing"]
    usage["usage<br/>anonymous measure (off by default)"]
  end

  subgraph signin["Accounts and sign-in"]
    auth["auth<br/>sign-up, sign-in, sessions, reset code"]
    teamsign["auth · team sign-in<br/>e-mail + phone + password, then a code"]
    guard["guard · throttle<br/>roles, per-address limits"]
    alerts["alerts<br/>security messages with the secret phrase"]
  end

  subgraph prospace["Professional space"]
    listings["listings<br/>draft, submit, edit"]
    mediam["media<br/>photos, icon"]
  end

  subgraph back["Back-office"]
    moderation["moderation<br/>queue, approve (ADMIN), reject (ADMIN)"]
    reportsb["reports<br/>take, resolve, dismiss"]
    catalogue["catalogue<br/>categories (changes: ADMIN)"]
    stats["statistics · usage<br/>figures, export"]
    spaces["spaces<br/>overview"]
    evaluation["search · evaluation<br/>reference queries (H4)"]
    weeklya["weekly<br/>write, publish (ADMIN)"]
    accounts["accounts · team<br/>accounts, moderators (ADMIN)"]
  end

  subgraph out["Sending"]
    mail["mail · Resend"]
    smsm["sms · Koonexia"]
  end

  subgraph data["Persistence"]
    dbm["database<br/>Kysely, migrations, roles"]
    pg[("PostgreSQL + PostGIS")]
  end

  visitor --> public
  pro --> auth
  pro --> prospace
  team --> teamsign
  team --> back

  auth --> guard
  teamsign --> guard
  teamsign --> alerts
  teamsign --> out
  auth --> out
  alerts --> mail

  public --> dbm
  signin --> dbm
  prospace --> dbm
  back --> dbm
  dbm --> pg
```

Also in `apps/api/src`, around every route: `security` (same-origin check on
JSON writes, security headers), `i18n` (French messages and their English
versions), `config` (settings check at start), `health` (health route).
`evaluation` holds the measures of the dissertation (performance, sensitivity),
run from the command line; the reference queries (H4) are served to the team by
`search`.
