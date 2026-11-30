// Shared trip plan storage for the Vercel copy of the planner.
// GET  /api/db            -> every collection: {plan:{id:doc}, custom:{...}, votes:{...}, settings:{...}, weather:{...}, people:{...}, wants:{...}, todo:{...}, pack:{...}}
// POST /api/db {op, path, value}   op = "set" | "delete", path = "collection/docId"
// Storage: Upstash Redis over its REST API (added from the Vercel Marketplace, which sets the env vars below).
// Optional: set TRIP_CODE in Vercel to require a code for edits; viewing stays open.

const COLS = ["plan", "custom", "votes", "settings", "weather", "people", "wants", "todo", "pack"];
const ID = /^[A-Za-z0-9_~-]{1,64}$/;
const MAX_BYTES = 8000;
const MAX_DOCS = 600;

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmds) {
  const r = await fetch(URL_ + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error("storage " + r.status);
  const out = await r.json();
  for (const x of out) if (x && x.error) throw new Error(x.error);
  return out.map((x) => x.result);
}

const key = (c) => "bi:" + c;

function send(res, code, body) {
  res.setHeader("Cache-Control", "no-store");
  res.status(code).json(body);
}

module.exports = async function handler(req, res) {
  if (!URL_ || !TOKEN) return send(res, 503, { error: "storage_not_configured" });
  try {
    if (req.method === "GET") {
      const rows = await redis(COLS.map((c) => ["HGETALL", key(c)]));
      const all = { locked: !!process.env.TRIP_CODE };
      COLS.forEach((c, i) => {
        const flat = rows[i] || [], o = {};
        for (let j = 0; j < flat.length; j += 2) {
          try { o[flat[j]] = JSON.parse(flat[j + 1]); } catch (e) {}
        }
        all[c] = o;
      });
      return send(res, 200, all);
    }
    if (req.method !== "POST") return send(res, 405, { error: "method" });

    const code = process.env.TRIP_CODE;
    if (code && req.headers["x-trip-code"] !== code) return send(res, 401, { error: "trip_code" });

    let b = req.body;
    if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = null; } }
    if (!b || typeof b.path !== "string") return send(res, 400, { error: "bad_request" });
    const [c, id, extra] = b.path.split("/");
    if (extra !== undefined || !COLS.includes(c) || !ID.test(id || "")) return send(res, 400, { error: "bad_path" });

    if (b.op === "delete") {
      await redis([["HDEL", key(c), id]]);
      return send(res, 200, { ok: true });
    }
    if (b.op !== "set" || !b.value || typeof b.value !== "object" || Array.isArray(b.value)) return send(res, 400, { error: "bad_value" });
    const json = JSON.stringify(b.value);
    if (Buffer.byteLength(json) > MAX_BYTES) return send(res, 413, { error: "too_big" });
    const [n, exists] = await redis([["HLEN", key(c)], ["HEXISTS", key(c), id]]);
    if (!exists && n >= MAX_DOCS) return send(res, 507, { error: "full" });
    await redis([["HSET", key(c), id, json]]);
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, 500, { error: "storage_error" });
  }
};
