# Exorai

AI usage and cost tracking. This is the application skeleton.

| Part     | Tech                 | Location   | Local address         |
| -------- | -------------------- | ---------- | --------------------- |
| Web      | Next.js, Tailwind    | `apps/web` | http://localhost:3000 |
| API      | NestJS, TypeORM      | `apps/api` | http://localhost:4000/api |
| Database | PostgreSQL           |            | localhost:5432        |

## Setup

Open `exorai.code-workspace` in VS Code, then:

```sh
npx npm@11 install                 # npm 10.9 crashes on this dependency tree
brew services run postgresql@14    # start PostgreSQL (until logout or `brew services stop`)
createdb exorai                    # first time only
cp apps/api/.env.example apps/api/.env   # first time only, then set DATABASE_URL
                                         # and EXORAI_ENCRYPTION_KEY
npm run db:migrate                 # create or update the tables
npm run dev                        # web and API together
```

## DBeaver

New connection → PostgreSQL: host `localhost`, port `5432`, database `exorai`,
user and password as in `DATABASE_URL`. A Homebrew install uses your macOS
username with an empty password.

## Commands

```sh
npm run build
npm run lint
npm test          # needs PostgreSQL running and migrated
npm run db:status # which migrations have run
npm run db:revert # undo the latest migration
```

## Database

| Table            | Holds |
| ---------------- | ----- |
| `organizations`  | Tenants. One default row until authentication exists. |
| `providers`      | An organization's provider connections (Ollama, OpenAI, ...) and their health. |
| `models`         | Models under a provider, enabled or not, with prices. |
| `customers`      | Applications, projects or external API consumers. |
| `api_keys`       | Exorai-issued keys per customer. Only a hash is stored. |
| `api_key_models` | Which models a key may call. No rows means none. |
| `usage_records`  | Per request: model, key, tokens, latency, status, cost. No prompts or responses. |
| `alerts`         | Budget and anomaly alert settings. |

Every table except `organizations` carries `organization_id`, and references
between tables include it, so the database rejects links across organizations.
**Queries must still filter by organization**: this does not restrict reads.

Usage history blocks deleting its provider, model, customer or
key on its own (disable or revoke instead). Deleting an organization removes
everything it owns.

To change the schema, edit `apps/api/src/database/entities/` (add new entities to
`database.options.ts`), then generate, review and apply a migration. Review it
closely: TypeORM compares constraints by name only, so give a redefined
constraint a new name or edit the migration by hand.

```sh
npm run db:generate -w @exorai/api -- src/database/migrations/DescribeTheChange
npm run db:migrate
```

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
- Others are listed as coming soon.

Provider keys are encrypted (AES-256-GCM) with `EXORAI_ENCRYPTION_KEY` from
`apps/api/.env`, never returned by the API, and sent only to that provider's
fixed address. Back that setting up: without it, stored keys cannot be read.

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

Applications call `http://127.0.0.1:4000/api/v1` with an Exorai key. It follows
OpenAI's API, so their client libraries work with that base URL.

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

## Security before authentication

**Do not expose port 4000 to others yet.** The gateway checks Exorai keys, but
the management routes beside it (providers, keys, customers) have no
authentication. Giving customers access needs authentication first, or a proxy
that forwards only `/api/v1/`.

The web app and API listen on `127.0.0.1` only; keep it that way for now. The API
connects to whatever provider address it is given, so before others can use it,
add authentication and restrict which addresses are allowed.

## Status

Done: layout and navigation, light/dark/system appearance, multi-tenant schema
and migrations, provider connections and model selection, API keys with their
controls, customers, AI gateway with usage tracking, dashboard.

The dashboard (`GET /api/dashboard?days=7|30|90&timezone=...`) shows totals,
daily usage, a breakdown by customer, key and model, and the latest requests.
Days follow the browser's time zone. Requests refused by a key's limits are not
recorded.

Next: authentication and authorization.
