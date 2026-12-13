// Em tool server - single endpoint Retell custom functions call during a phone call.
// Auth: ?k=<TOOL_SECRET> query param (Retell custom functions cannot be trusted to keep headers secret-safe in logs, and this keeps wiring simple).
// Queue storage: Upstash Redis via REST (env UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN, or Vercel KV_REST_API_URL / KV_REST_API_TOKEN).

import memory from "../memory.json" with { type: "json" };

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

function searchMemory(query) {
  const terms = String(query || "").toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  const scored = memory.map((doc) => {
    const text = (doc.title + " " + doc.text).toLowerCase();
    let score = 0;
    for (const t of terms) if (text.includes(t)) score += 1;
    return { doc, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 2);
  if (!scored.length) return { found: false, message: "Nothing in memory matches that. Say you do not have that detail rather than guessing." };
  return { found: true, results: scored.map((x) => ({ title: x.doc.title, text: x.doc.text })) };
}

async function getWeather(city) {
  const q = encodeURIComponent(city || "O'Fallon, Missouri");
  const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=1&language=en&format=json`)).json();
  const place = g.results && g.results[0];
  if (!place) return { error: `No location found for ${city}` };
  const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m&temperature_unit=fahrenheit&timezone=auto`)).json();
  const c = w.current || {};
  return { place: `${place.name}, ${place.admin1 || ""}`, temperature_f: c.temperature_2m, weather_code: c.weather_code, wind_mph: c.wind_speed_10m, time: c.time };
}

export default async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }
  const secret = process.env.TOOL_SECRET;
  if (!secret || req.query.k !== secret) { res.status(401).json({ error: "unauthorized" }); return; }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};
  // Retell sends { name / tool name, args: {...}, call: {...} } depending on config; be liberal.
  const tool = body.tool || body.name || body.function_name || "";
  const args = body.args || body.arguments || body.parameters || {};
  const callId = (body.call && body.call.call_id) || body.call_id || null;

  try {
    switch (tool) {
      case "get_current_time": {
        const now = new Date();
        const fmt = (tz) => now.toLocaleString("en-US", { timeZone: tz, weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
        res.status(200).json({ central: fmt("America/Chicago"), utc: now.toISOString() });
        return;
      }
      case "search_memory": {
        res.status(200).json(searchMemory(args.query));
        return;
      }
      case "get_weather": {
        res.status(200).json(await getWeather(args.city));
        return;
      }
      case "request_picture":
      case "leave_note": {
        if (!REDIS_URL || !REDIS_TOKEN) { res.status(200).json({ queued: false, error: "queue storage not configured" }); return; }
        const item = JSON.stringify({ tool, args, call_id: callId, at: new Date().toISOString() });
        await redis(["LPUSH", "em-tool-queue", item]);
        res.status(200).json({ queued: true, message: tool === "request_picture" ? "The picture request is queued. Em in chat will make it and send it to Joe in the chat within a few minutes. Tell Joe to check his chat shortly." : "Note saved. Em in chat will pick it up within a few minutes." });
        return;
      }
      default:
        res.status(200).json({ error: `unknown tool: ${tool}` });
    }
  } catch (e) {
    res.status(200).json({ error: String(e && e.message || e) });
  }
}
