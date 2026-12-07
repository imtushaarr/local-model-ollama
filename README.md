# Exorai

AI usage and cost tracking, with a self-hosted gateway: it issues its own keys
for your local and cloud models, applies each key's limits, and records tokens
and cost. Prompts and replies are never stored.

| Part     | Tech                 | Location   | Local address             |
| -------- | -------------------- | ---------- | ------------------------- |
| Web      | Next.js, Tailwind    | `apps/web` | http://localhost:3000     |
| API      | NestJS, TypeORM, Prisma | `apps/api` | http://localhost:4000/api |
| Database | PostgreSQL           |            | localhost:5432            |

**Contents:** [Setup](#setup) · [Using it](#using-it) · [Settings](#environment-settings) ·
[Commands](#commands) · [Database](#database) · [Prisma](#prisma) · [Dashboard](#dashboard) ·
[Providers](#providers) · [Models](#models) · [API keys](#api-keys) ·
[Gateway](#gateway) · [Customers](#customers) · [Optimization](#optimization) ·
[Exports](#csv-export) · [Alerts](#alerts) · [Accounts](#accounts-and-login) ·
[Deploying](#deploying) · [Troubleshooting](#troubleshooting) · [Status](#status)

## Setup

For development on macOS. It needs Node.js 22.12 or later, PostgreSQL, and for
local models [Ollama](https://ollama.com). For a server, see
[Deploying](#deploying).

Open `exorai.code-workspace` in VS Code, then:

```sh
npx npm@11 install                 # npm 10.9 crashes on this dependency tree
brew services run postgresql@14    # start PostgreSQL (until logout or `brew services stop`)
createdb exorai                    # first time only
cp apps/api/.env.example apps/api/.env   # first time only, then set DATABASE_URL
                                         # and EXORAI_ENCRYPTION_KEY
npm run db:migrate                 # create or update the tables
npm run account                    # create your login
npm run dev                        # web and API together
```

## Using it

1. Log in at http://localhost:3000.
2. **Integrations:** connect a provider, select models and set their prices.
3. **API Keys:** create a key, choosing who it is for, its models and limits.
   Copy it: it is shown once.
4. Point your application at the [gateway](#gateway) with that key.
5. Watch usage on the **Dashboard** and set budgets under **Alerts**.

## Environment settings

In development these are in `apps/api/.env`. On a server they come from
`.env.production`, and `compose.yaml` sets most of them itself.

| Setting                  | For |
| ------------------------ | --- |
| `DATABASE_URL`           | PostgreSQL connection. Required. |
| `EXORAI_ENCRYPTION_KEY`  | 32 bytes in base64, encrypts provider keys. Required. |
| `PORT`, `HOST`           | Where the API listens. Default `127.0.0.1:4000`. |
| `WEB_ORIGINS`            | Addresses the web app is served from. Default: localhost:3000. |
| `SESSION_COOKIE_SECURE`  | `true` wherever the app is served over HTTPS. |
| `TRUST_PROXY`            | Number of reverse proxies in front of the API. Default 0. |
| `PROVIDER_ALLOWED_HOSTS` | Private addresses Ollama may be at. See [Providers](#providers). |
| `ERROR_WEBHOOK_URL`      | Slack or Discord webhook for errors. |
| `API_URL` (web)          | Where the web app forwards `/api`, read when it is built. |

## DBeaver

New connection → PostgreSQL: host `localhost`, port `5432`, database `exorai`,
user and password as in `DATABASE_URL`. A Homebrew install uses your macOS
username with an empty password.

Tables are under `exorai` → Schemas → `public` → Tables; open one and choose the
**Data** tab, and refresh (F5) after a change. Columns are `snake_case`
(`created_at`) where the code says `createdAt`. `api_keys.key_hash` is a hash:
the key itself is stored nowhere. Editing rows here skips the API's checks.

## Commands

```sh
npm run dev       # web and API; dev:web or dev:api for one of them
npm run build
npm run lint
npm test          # unit and end-to-end; needs PostgreSQL running and migrated
npm run db:status # which migrations have run
npm run db:revert # undo the latest migration
npm run prisma:check -w @exorai/api  # does the Prisma schema match? (see Prisma)
```

A built API needs no development packages. From `apps/api`:

```sh
npm run db:migrate:prod   # apply migrations
npm run account:prod      # create a login (see Accounts and login)
npm run monitor           # watch a running installation
```

## Database

| Table            | Holds |
| ---------------- | ----- |
| `organizations`  | Tenants. Each account belongs to one. |
| `users`          | Accounts: email and a password hash. |
| `sessions`       | Signed-in browsers. Only a hash of each cookie is stored. |
| `providers`      | An organization's provider connections (Ollama, OpenAI, ...) and their health. |
| `models`         | Models under a provider, enabled or not, with prices. |
| `customers`      | Applications, projects or external API consumers. |
| `api_keys`       | Exorai-issued keys per customer. Only a hash is stored. |
| `api_key_models` | Which models a key may call. No rows means none. |
| `usage_records`  | Per request: model, key, tokens, latency, status, cost. No prompts or responses. |
| `alerts`         | Spending budgets. |

Every table except `organizations` carries `organization_id`, and references
between tables include it, so the database rejects links across organizations.
**Queries must still filter by organization**: this does not restrict reads.

Usage history blocks deleting its provider, model, customer or
key on its own (disable or revoke instead). Deleting an organization removes
everything it owns.

To change the schema (then [update Prisma](#prisma)), edit `apps/api/src/database/entities/` (add new entities to
`database.options.ts`), then generate, review and apply a migration. Review it
closely: TypeORM compares constraints by name only, so give a redefined
constraint a new name or edit the migration by hand.

```sh
npm run db:generate -w @exorai/api -- src/database/migrations/DescribeTheChange
npm run db:migrate
```

## Prisma

Prisma 7 reads and writes data; **TypeORM still owns the schema**. The Customers
module uses Prisma, the other modules use TypeORM, on the same tables.

| Where (in `apps/api`)  | What |
| ----------------------- | ---- |
| `prisma/schema.prisma`  | Models, introspected from the database |
| `prisma.config.ts`      | For the Prisma command line; reads `DATABASE_URL` |
| `src/prisma/`           | `PrismaModule`, `PrismaService`, error codes |
| `src/generated/prisma/` | The generated client. Not in git. |

`npm install` brings Prisma with it, and `DATABASE_URL` is the only setting. The
`dev`, `build`, `lint`, `test`, `account` and `db:*` scripts generate the client
first. From `apps/api`:

```sh
npm run prisma:generate   # make the client, e.g. after switching branches
npm run prisma:pull       # update the schema from the database, then generate
npm run prisma:check      # fail if the schema and the database differ
```

**Changing the schema:** edit the TypeORM entity, run `db:generate` and
`db:migrate` as under [Database](#database), then `npm run prisma:pull` and
review the diff. New models and fields arrive with database names: rename them
with `@map`/`@@map`, and add `@updatedAt` to any `updated_at`. Existing renames
are kept.

**Do not run `prisma migrate dev`, `migrate reset` or `db push`.** They treat the
Prisma schema as the owner of the database, which can mean losing data or
constraints.

**Using it in another module:** import `PrismaModule`, inject `PrismaService`, and
follow `customers.service.ts`.

- Filter every query by `organizationId`.
- Key hashes, provider credentials and password hashes are left out of results
  unless asked for.
- A transaction cannot span Prisma and TypeORM, so move code that shares one
  together.
- Prisma's connections run in UTC. Keep that setting in `prisma.service.ts`:
  without it, times are read wrongly.
- `Decimal` and `BigInt` columns are not strings, as they are in TypeORM. Convert
  them before returning them.

### Moving migrations to Prisma

Do this only once no module uses TypeORM. The baseline must come from
`pg_dump`: Prisma's own would leave out the check constraints.

1. Create an empty database and run `npm run db:migrate` against it.
2. `mkdir -p prisma/migrations/0_init`, then:
   ```sh
   pg_dump "$EMPTY_DATABASE_URL" --schema-only --no-owner --no-privileges \
     --exclude-table='migrations*' |
     grep -vE "^\\\\|set_config\('search_path'" > prisma/migrations/0_init/migration.sql
   ```
3. Add the row that migration `DefaultOrganization` inserts: a schema dump holds
   no data.
4. On each existing database, after a backup:
   `npx prisma migrate resolve --applied 0_init`. This records the baseline
   without running it.
5. Replace `migrate.cli.js` in `compose.yaml` and CI with
   `prisma migrate deploy`.

## Dashboard

Totals, daily usage, the top five models and customers, and the five latest
requests, over 7, 30 or 90 days or any two dates up to 366 days apart
(**Custom**). **View all** opens the full breakdown (customer, API key or model)
or the latest 20 requests. Days follow the browser's time zone. Requests refused
by a key's limits are not recorded. It lays out for phones through large
monitors.

The route is `GET /api/dashboard` with `timezone`, and `days=7|30|90` or `from`
and `to`.

## Providers

**Connect Provider** on the Integrations page, then choose which models to use.

- **Ollama (Local)** needs only its address. Pick from the suggested models
  (`apps/api/src/providers/provider.catalog.ts`) or type a name from
  [ollama.com/search](https://ollama.com/search). Models not yet on the machine
  are downloaded one at a time, after checking disk space (5 GB is kept spare).
  Downloads are tracked in memory: after an API restart, select the model again.
- **OpenAI, OpenRouter, DeepSeek, Groq, NVIDIA, Mistral, xAI, Together,
  Fireworks and Cerebras** need an API key. The connection is saved only if the
  key can fetch the model list. NVIDIA offers no way to check a key.
- Others are not offered yet.

Provider keys are encrypted (AES-256-GCM) with `EXORAI_ENCRYPTION_KEY` from
`apps/api/.env`, never returned by the API, and sent only to that provider's
fixed address. Back that setting up: without it, stored keys cannot be read.

An Ollama address must be public, or listed by the server operator in
`PROVIDER_ALLOWED_HOSTS` (`host:port`, comma-separated). Unset, outside
production, this computer's Ollama on port 11434 is allowed. Everything else
private, loopback or link-local is refused, both when saved and when called.
Every account can reach what is listed, and accounts using the same Ollama share
its models.

| Route (under `/api/providers`)   | Does |
| -------------------------------- | ---- |
| `GET /catalog`                   | Providers that can be chosen |
| `GET, POST /`                    | List, or connect: `type`, optional `name`, `apiKey` or `baseUrl` |
| `PATCH /:id`                     | Rename or replace the key |
| `DELETE /:id`                    | Remove it, unless it has usage history |
| `POST /:id/check`                | Test the connection and save the result |
| `POST /:id/sync`                 | Refresh the model list |
| `GET /:id/models`                | List its models. Selected ones are `enabled`. |
| `GET /:id/library`               | Ollama: suggested models and free space |
| `GET, POST, DELETE /:id/downloads` | Ollama: list, start (`name`) or cancel (`?name=`) |

Changes must be sent as `application/json`.

## Models

**Settings** on a selected model (Integrations page) holds its display name,
default prices in US dollars per million tokens and, for Ollama, how the machine
runs it: `num_ctx`, `keep_alive` and `repeat_penalty`. `num_predict` is not
accepted, so that a key's `max_tokens` cannot be overridden.

| Route (under `/api/models`) | Does |
| --------------------------- | ---- |
| `GET /`, `GET /:id`         | List models, or read one |
| `PATCH /:id`                | `enabled`, `displayName`, prices, `providerOptions` |

## API keys

Created on the **API Keys** page for a project or customer, marked internal,
external or personal.

- A key is `exo_` followed by 256 random bits. Only its SHA-256 hash and first
  12 characters are stored. The full key is returned once.
- Each key has its allowed models (only selected ones can be added), a price per
  model (or the model's default), response settings, a credit limit in US
  dollars, requests per minute and an expiry.
- `settings.max_tokens` is the ceiling on response length.
- Pausing can be undone; revoking cannot. Regenerating revokes the key and makes
  a replacement with the same terms; what was spent carries over.

| Route (under `/api/api-keys`) | Does |
| ----------------------------- | ---- |
| `GET /`                       | All keys, with owner, spending and status |
| `POST /`                      | Create: `name`, `customerId` or `customer`, `models`, `settings`, limits |
| `PATCH /:id`                  | Change terms, or pause with `enabled` |
| `POST /:id/revoke`            | Revoke |
| `POST /:id/regenerate`        | Replace |

## Gateway

Applications call `http://127.0.0.1:4000/api/v1` with an Exorai key, or
`https://your-domain/api/v1` once deployed; the **API Keys** page shows which. It
follows OpenAI's API, so their client libraries work with that base URL.

```sh
curl http://127.0.0.1:4000/api/v1/chat/completions \
  -H "Authorization: Bearer $EXORAI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model": "qwen3.5:9b", "messages": [{"role": "user", "content": "Hello"}]}'
```

| Route (under `/api/v1`)   | Does |
| ------------------------- | ---- |
| `GET /models`             | What the key may call. A name held by two connections is `connection/name`. |
| `POST /chat/completions`  | Chat, streamed or whole, with tools and JSON output |

How a request is treated:

- Refused if the key is unknown, revoked or expired (401), paused or its
  customer disabled (403), over its requests per minute (429) or out of credit
  (402). Refused requests are not recorded.
- The key's settings apply unless the request sets its own. `max_tokens` can
  only be lowered, and is lowered further to what the remaining credit buys.
- Unlisted request fields are dropped. `n` above 1 is refused.
- `timeout_ms` limits the wait for a whole answer, or the silence within a
  stream. Retries apply only before the provider starts answering.
- Every admitted request is recorded: model, tokens, cost, status and duration.
  Prompts and answers are not stored. If a provider reports no token counts, or
  the caller leaves a stream early, they are estimated.
- Ollama thinking models think by default; send `"reasoning_effort": "none"` to
  turn that off. Thinking is returned as `reasoning` and counts as output.
- Images must be base64 data URLs for Ollama.

Credit is spent only where a price is set. Input tokens are estimated before a
request, so the last one may overrun a limit slightly. Rate limits and credit
held by running requests live in memory: **run a single API process**.

## Customers

Projects, applications and external API consumers: `GET, POST /api/customers`
and `GET, PATCH, DELETE /api/customers/:id`. Deleting one removes its keys.
The list on that page shows each customer's active keys, requests, tokens and
spend over 7, 30 or 90 days. An external ID is set when editing a customer.

## Optimization

The **Optimization** page (`GET /api/optimization`) works from successful
requests of the last 30 days, per key and model:

- **Cheaper models:** what the same tokens would cost on another selected model,
  at today's prices (the key's own, else the model's). Shown when at least 10%
  is saved. A model that keeps tool and image support is preferred; otherwise
  what is lost is stated. Models without a price are never counted as free.
- **Long replies:** thinking models averaging 300 output tokens or more.
- **Comparison:** price, size, reply length and measured speed of each model.

Only price is compared. Exorai stores no prompts or answers, so it cannot judge
whether another model answers as well.

## CSV export

**Export file → CSV file** on the dashboard downloads a date range, optionally for one
customer or key, either as totals per customer, key and model (for billing) or
as one line per request. Days follow the browser's time zone, costs are in US
dollars as recorded at the time, and a regenerated key counts as the same key.
Text that a spreadsheet would run as a formula is prefixed with `'`. A file
holds at most 100,000 lines; a larger one is refused, not cut short.

The route is `GET /api/dashboard/export` with `contents` (`summary` or
`requests`), `from`, `to`, `timezone` and optionally `customerId` or
`keySeriesId`.

## PDF export

**Export file → PDF file** on the dashboard opens a usage report for a date range, optionally
for one customer or key: totals, a table per customer with a line for each key
and model, and the overall amount. **Print or save as PDF** uses the browser's
print window, where "Save as PDF" makes the file. It is a record of usage, not a
tax invoice. The figures come from `GET /api/dashboard/report`, which takes
`from`, `to`, `timezone` and optionally `customerId` or `keySeriesId`.

## Alerts

The **Alerts** page and the count on the bell show what needs attention:

- keys with 80% or more of their credit used;
- keys expiring within 7 days, or expired in the last 7;
- keys with at least 3 failed requests in the last 24 hours, making up 20% or
  more of their requests;
- spending budgets that are 80% spent or exceeded.

Budgets cover all of an organization's spending per day, week (from Monday) or
month, and only warn: a key's credit limit is what stops requests. Warnings are
worked out when asked for. Nothing runs in the background, nothing is emailed,
and requests refused by a key's limits are not counted as failures.

| Route (under `/api/alerts`) | Does |
| --------------------------- | ---- |
| `GET /?timezone=...`        | Warnings and budgets |
| `POST /budgets`             | `name`, `period`, `thresholdUsd` |
| `PATCH, DELETE /budgets/:id` | Change, pause with `enabled`, or remove |

## Accounts and login

There is no sign-up page and no forgotten-password link: accounts are made, and
lost passwords replaced, in a terminal. Someone logged in can change their
password under **Settings**.

```sh
npm run account   # new email: creates it. Existing email: asks to set a new password.
```

The first account takes over everything created before accounts existed. Every
later account starts with its own empty organization and sees nothing else.

- Every page and every `/api` route needs a login, except `/api/health`,
  `/api/auth/sign-in`, `/api/auth/sign-out` and the gateway (`/api/v1`), which
  takes Exorai keys instead.
- Passwords are hashed with scrypt. A login lasts up to 14 days and ends after
  3 days without use. Changing a password logs the account out everywhere.
- Sign-in is limited to 10 attempts per email from one address in 15 minutes,
  and 30 a minute per address; wrong passwords also answer more slowly. Someone
  else's guessing does not lock the owner out. Changing a password is limited
  per account. The counts live in memory.
- Without a terminal, from a built API:
  `echo "$PASSWORD" | node dist/auth/account.cli.js --email you@example.com --password-stdin`
  (or `ACCOUNT_EMAIL` and `ACCOUNT_PASSWORD_FILE`). An existing account is left
  alone unless `--reset` is added.

| Route (under `/api/auth`) | Does |
| ------------------------- | ---- |
| `POST /sign-in`           | `email`, `password`; sets the session cookie |
| `POST /sign-out`          | Ends the session |
| `GET /me`                 | The signed-in email |
| `POST /password`          | `currentPassword`, `newPassword`; logs out other browsers |

**Settings** holds the password and the light, dark or system theme.
`GET /api/settings` returns the email and organization, and
`PATCH /api/settings/organization` renames it (`name`); no screen does yet.

## Deploying

`compose.yaml` runs PostgreSQL, migrations, the API, the web app, Caddy (HTTPS),
backups and a health monitor. The server needs Docker with Compose, ports 80 and
443 open, and a domain pointing at it.

```sh
cp .env.production.example .env.production && chmod 600 .env.production  # fill it in
docker compose --env-file .env.production up -d --build

# Create your login (the password is read from standard input, not shown).
read -rs PASSWORD && printf '%s\n' "$PASSWORD" |
  docker compose --env-file .env.production exec -T api \
  node dist/auth/account.cli.js --email you@example.com --password-stdin
```

- Keep `.env.production` out of git, with a copy of its secrets elsewhere.
- Run **one API**. Rate limits, reserved credit and model downloads are in its
  memory; a second one refuses to start.
- With `NODE_ENV=production` the API will not start unless
  `SESSION_COOKIE_SECURE=true`, `WEB_ORIGINS` is `https://`, `TRUST_PROXY` is
  set and the encryption key is valid. `compose.yaml` sets these.
- `API_URL` is fixed into the web app when it is built (a build argument).
- If another proxy or CDN is put in front of Caddy, configure Caddy to trust it,
  or every visitor counts as one address.
- For models on the server itself, add `--profile ollama`, set
  `PROVIDER_ALLOWED_HOSTS=ollama:11434` and connect `http://ollama:11434`.

### Updating

`.github/workflows/ci.yml` tests every push and starts the whole stack once.
**Deploy** (Actions tab, run by hand) copies `main` to the server over SSH, backs
up the database, rebuilds and restarts; the secrets it needs are listed at the
top of `deploy.yml`. Or on the server: `docker compose --env-file .env.production up -d --build`.

### Backups

The `backup` service writes a gpg-encrypted dump at start and every 24 hours to
`backups/database/` (kept 14 days), and an encrypted copy of
`EXORAI_ENCRYPTION_KEY`, under its own passphrase, to `backups/key/`.

**These stay on the server.** Copy both folders elsewhere on a schedule, and keep
the two passphrases somewhere that is not the server.

```sh
alias dc='docker compose --env-file .env.production'
dc run --rm backup backup.sh                 # back up now
dc stop api web                              # before restoring
dc run --rm backup restore.sh /backups/database/<file>.dump.gpg --yes
dc up -d
gpg -d backups/key/encryption-key-<id>.gpg   # recover the encryption key
```

### Monitoring

Set `ERROR_WEBHOOK_URL` to a Slack or Discord incoming webhook. It receives API,
web-server and browser errors (secrets and email addresses removed; no request
bodies), outages of the web app, API or database, and failed or stale backups.
The monitor runs on the same server, so also point an outside uptime service at
`https://your-domain/api/health` to hear about the server itself going down.
The web app sends its errors to `POST /api/client-errors`, which needs no login
and is rate limited.

## Troubleshooting

| Problem | Cause and fix |
| ------- | ------------- |
| `EADDRINUSE ... 127.0.0.1:4000` | Exorai is already running. Use it, or stop the other `npm run dev` first. `lsof -nP -iTCP:4000 -sTCP:LISTEN` shows what holds the port. |
| `Cannot find module '.../generated/prisma/client.js'` | The Prisma client has not been made. `npm run prisma:generate -w @exorai/api`. |
| `This address is not allowed` | The Ollama address is private. List it in `PROVIDER_ALLOWED_HOSTS`. |
| `Another Exorai API is already using this database` | In production only one API may run. Stop the other one. |
| `Not starting: fix these production settings` | The message lists what to change in the settings. |
| A stored provider key cannot be read | `EXORAI_ENCRYPTION_KEY` changed. Restore the old one, or replace the provider's key. |

## Status

Done: layout and navigation, light/dark/system appearance, multi-tenant schema
and migrations, provider connections and model selection, API keys with their
controls, customers, AI gateway with usage tracking, dashboard, login, alerts,
settings, CSV and PDF export, optimization, and the setup for deploying:
containers with HTTPS, backups, monitoring and workflows. Prisma is set up, and
the Customers module uses it.

Limits: one API process per installation; one account per organization, with no
teams, roles or single sign-on; no sign-up or password-reset page; the gateway
offers chat completions and the model list only.

Next: a server and domain to deploy to.
