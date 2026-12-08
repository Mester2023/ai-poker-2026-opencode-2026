# Poker API server

Stateless Node.js HTTP API (no database) that uses the AI SDK + Vercel AI Gateway
for bot decisions and optional table commentary.

## Run

```bash
# From the repo root
npm run dev:server      # watch mode (tsx)
npm run start:server    # one-off
npm run dev             # server + Angular client together
```

The server listens on `PORT` (default `3001`). The Angular dev server proxies
`/api` to `http://localhost:3001` via `proxy.conf.json`.

## Env

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_GATEWAY_API_KEY` | — | Gateway key. Without it the server uses deterministic fallbacks. |
| `AI_MODEL` | `openai/gpt-5.6-luna` | Gateway `provider/model` string. |
| `PORT` | `3001` | HTTP port. |
| `AI_REQUEST_TIMEOUT_MS` | `12000` | Per-request timeout before fallback. |

Copy `.env.example` if you use a local env loader; the server reads `process.env`
directly and does not require a DB.

## Endpoints

### `GET /api/health`

```json
{ "status": "ok", "aiConfigured": true, "model": "openai/gpt-5.6-luna" }
```

### `POST /api/bot/action`

Preferred body (sanitized context):

```json
{ "context": { "botId": "p2", "botHoleCards": [], "legalActions": [], "...": "..." } }
```

Also accepts the Angular client shape:

```json
{ "state": { "...GameState": true }, "playerId": "p2", "legalActions": [] }
```

Returns `{ action, reason?, source, model }`. The action type is checked against
`legalActions`; bet/raise amounts are rounded and clamped to min/max. Invalid AI
output, timeouts, or errors return a deterministic safe action (check → cheap
call → fold).

### `POST /api/commentary` (alias: `POST /api/bot/commentary`)

Body: `{ "state": { "...GameState": true }, "lastAction": { ... } }` or
`{ "summary": "Botty calls 20" }`.

- Default (`Accept: application/json`): `{ "text": "...", "source", "model" }`
- Streaming: `POST /api/commentary?stream=1` or `Accept: text/plain` returns
  chunked `text/plain` as the model generates.

Missing key/errors stream or return a deterministic fallback line instead of
failing the game.
