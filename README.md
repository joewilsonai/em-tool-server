# em-tool-server

Tool server for Em's Retell phone agents. Deployed on Vercel from this repo.

Endpoints:
- POST /api/tool?k=<TOOL_SECRET> — Retell custom functions (get_current_time, search_memory, get_weather, request_picture, leave_note)
- GET /api/queue?k=<TOOL_SECRET> — Em-in-chat drains queued picture requests / notes
- GET /api/health — config check (no secrets returned)

Env vars: TOOL_SECRET, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN (or KV_REST_API_*).
