# Krikbuzz Live

Krikbuzz Live is a real-time cricket match centre. It combines a MongoDB-backed
demo match simulator and fan features with optional CricketData.org live scores.

```text
React + Vite browser
  ├─ REST API ────────────────┐
  └─ WebSocket /ws ──────────┤
                             v
                   Express + ws (Node.js)
                    ├─ demo ball simulator
                    ├─ predictions, chat, Ask
                    ├─ optional real-score API
                    └─ AI moderation/commentary/Q&A
                             |
                             v
                       MongoDB (Mongoose)
```

## Environment

Create `backend/.env` (for example, copy `backend/.env.example`) and configure:

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | No | Backend port; defaults to `5000`. |
| `MONGO_URI` | Yes | MongoDB connection string. |
| `JWT_SECRET` | Yes | Secret used to sign and verify auth tokens. |
| `GEMINI_API_KEY` | No | Enables Gemini moderation, commentary, and Ask answers; fallback behavior is used when unavailable. |
| `CRICKET_DATA_API_KEY` | No | Enables the optional Real Scores endpoint and match selection. |

Do not commit `backend/.env` or put real credentials in `.env.example`.

## Run locally

Start MongoDB and run the backend in one terminal:

```powershell
cd backend
npm install
npm run dev
```

The backend listens on `http://localhost:5000` by default. In another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`).
The frontend defaults to the deployed backend at
`https://krikbuzz-live-backend-gj41.onrender.com`; its WebSocket URL is derived
as `wss://...`. To use the local backend instead, set this before `npm run dev`
in the frontend terminal:

```powershell
$env:VITE_API_URL = "http://localhost:5000"
npm run dev
```

`VITE_WS_URL` can be set separately if the WebSocket endpoint uses a different
host. The local demo simulator starts after the backend connects to MongoDB.

## Tests

The unit tests run without a server. Contract smoke tests require the backend,
MongoDB, and demo match to be running:

```powershell
cd backend
npm test
```

The contract tests default to `http://localhost:5000`. Set `API_BASE_URL` to
target another local backend URL.

## API contract

Unless noted, successful endpoints return JSON. Protected endpoints expect
`Authorization: Bearer <token>`.

| Method | Path | Auth | Contract |
|---|---|---|---|
| `GET` | `/api/health` | - | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | - | Body `{ name, email, password }`; `201` `{ token, user }`. |
| `POST` | `/api/auth/login` | - | Body `{ email, password }`; `{ token, user }`. |
| `GET` | `/api/matches` | - | Demo/database matches, with computed `overs` and `runRate`. |
| `GET` | `/api/matches/:id/balls?since=<seq>` | - | `{ balls }`, sorted by increasing `seq`; omitting `since` starts at `0`. |
| `POST` | `/api/matches/:id/simulate` | Admin | Generates one simulator ball; `404` if the match is absent. |
| `POST` | `/api/matches/:id/predictions` | Fan | Body `{ innings, over, bucket }`; returns `201` `{ prediction }`. |
| `GET` | `/api/matches/:id/leaderboard` | - | `{ leaderboard: [{ userId, name, points, predictionsCount }] }`. |
| `GET` | `/api/matches/:id/chat` | - | `{ messages }`, oldest to newest, up to 50. |
| `POST` | `/api/matches/:id/chat` | Fan | Body `{ text }`; broadcasts accepted chat. Rate limit: 5 requests per 10 seconds per user; moderated messages may return `422`, rate limit returns `429`. |
| `POST` | `/api/matches/:id/ask` | - | Body `{ question }`; returns `{ answer }` grounded in match data. |
| `GET` | `/api/real-matches` | - | `{ matches, cached, updatedAt }`; CricketData.org results cached for 5 minutes. Returns `503` if its key is not configured. |

## WebSocket contract

Connect to:

```text
ws://localhost:5000/ws?matchId=demo&since=0
```

`matchId` defaults to `demo`; `since` is the last received sequence and defaults
to `0`. Server messages:

| `type` | Payload | Meaning |
|---|---|---|
| `ball` | `{ type, seq, data }` | New or replayed ball, in sequence order. |
| `commentary` | `{ type, seq, commentary }` | AI commentary update for that ball. |
| `chat` | `{ type, data }` | New fan chat message. |
| `leaderboard_update` | `{ type, over, innings, actualBucket }` | An over was scored; refresh the leaderboard. |

## Core design decisions

1. **Reconnect replay:** Every ball has a monotonically increasing `seq`.
   Clients reconnect with `?since=<last-seq>`. The WebSocket hub queries balls
   newer than that sequence and buffers concurrent live balls while replay is
   in progress, then flushes the buffer without duplicating already-sent balls.
2. **Grounded AI answers:** The Ask endpoint computes the demo match summary
   from MongoDB, or supplies only fields received for a real match. Gemini is
   instructed to answer only from that data; deterministic fallback answers
   use the same known values and refuse unrelated or unsupported questions.
3. **Scaling to 100,000 fans:** A single Node.js WebSocket instance will first
   face per-connection memory/CPU pressure and fan-out cost. MongoDB polling and
   writes for replay, balls, and chat also become bottlenecks. Scale with
   horizontal Node instances coordinated by Redis Pub/Sub, MongoDB read
   replicas for replay/read traffic, and CDN/edge caching for cacheable API
   responses (including the already cached real-match results).
