export default function handler(req, res) {
  res.status(200).json({
    ok: true,
    service: "em-tool-server",
    queue_configured: Boolean(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL),
    secret_configured: Boolean(process.env.TOOL_SECRET),
  });
}
