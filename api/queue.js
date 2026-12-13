// Em-in-chat polls this to drain the tool queue (picture requests, notes left on calls).
// Auth: ?k=<TOOL_SECRET>. GET pops all pending items (LPOP until empty).

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

async function redis(command) {
  const r = await fetch(REDIS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  return r.json();
}

export default async function handler(req, res) {
  const secret = process.env.TOOL_SECRET;
  if (!secret || req.query.k !== secret) { res.status(401).json({ error: "unauthorized" }); return; }
  if (!REDIS_URL || !REDIS_TOKEN) { res.status(200).json({ items: [], error: "queue storage not configured" }); return; }
  const items = [];
  for (let i = 0; i < 20; i++) {
    const out = await redis(["RPOP", "em-tool-queue"]);
    if (!out || !out.result) break;
    try { items.push(JSON.parse(out.result)); } catch { items.push({ raw: out.result }); }
  }
  res.status(200).json({ items });
}
