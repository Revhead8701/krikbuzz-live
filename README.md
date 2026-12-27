# Krikbuzz Live (core build)
Needs Node 20+ and MongoDB running locally (or an Atlas URI).
1. `npm install`
2. Copy `.env.example` to `.env` and change the secret and admin password.
3. `npm run dev`, then open http://localhost:3000
Tests: `npm test` (game rules only).

API: GET /api/health; POST /api/auth/signup|login; GET /api/matches, /:id, /:id/balls?since=, /:id/leaderboard, /:id/chat, /:id/predictions; POST /:id/predictions, /chat, /ask, /simulate (admin).
WebSocket: /ws?matchId=demo&since=N replays balls after N in order, then streams live.

Not yet built: React/Vite/Tailwind client, Gemini, API and 50-client tests, SQLite fallback.
