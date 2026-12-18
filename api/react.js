async function redisCmd(cmd) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error("Missing KV_REST_API_URL or KV_REST_API_TOKEN");

  const r = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error(`Redis error ${r.status}`);
  return r.json();
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    let body = req.body;
    if (typeof body === "string") {
      body = JSON.parse(body || "{}");
    }
    const id = String(body?.id || "").trim();
    const type = String(body?.type || "").trim();

    if (!/^[a-zA-Z0-9_-]{4,32}$/.test(id)) {
      return res.status(400).json({ error: "Invalid id" });
    }
    if (!["like", "unlike", "view"].includes(type)) {
      return res.status(400).json({ error: "Invalid type" });
    }

    const hash = type === "view" ? "views" : "likes";
    const delta = type === "unlike" ? -1 : 1;
    const out = await redisCmd(["HINCRBY", hash, id, delta]);
    let count = Number(out?.result || 0);
    if (count < 0) {
      await redisCmd(["HSET", hash, id, 0]);
      count = 0;
    }

    return res.status(200).json({ ok: true, id, type, count });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update reaction" });
  }
};
