function kstToday() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

async function redisPipeline(commands) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error("Missing KV_REST_API_URL or KV_REST_API_TOKEN");

  const r = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error(`Redis error ${r.status}`);
  return r.json();
}

function pairsToMap(arr) {
  const out = {};
  if (!Array.isArray(arr)) return out;
  for (let i = 0; i < arr.length; i += 2) {
    const n = Number(arr[i + 1]);
    if (n > 0) out[arr[i]] = n;
  }
  return out;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const todayKey = `day:${kstToday()}`;
    const isVisit = req.query && req.query.visit === "1";

    const cmds = isVisit
      ? [
          ["INCR", "site:views"],
          ["INCR", todayKey],
          ["EXPIRE", todayKey, 172800],
          ["HGETALL", "likes"],
          ["HGETALL", "views"],
        ]
      : [
          ["GET", "site:views"],
          ["GET", todayKey],
          ["HGETALL", "likes"],
          ["HGETALL", "views"],
        ];

    const data = await redisPipeline(cmds);
    const siteViews = Number(data[0]?.result || 0);
    const todayViews = Number(data[1]?.result || 0);
    const likes = pairsToMap(data[isVisit ? 3 : 2]?.result);
    const views = pairsToMap(data[isVisit ? 4 : 3]?.result);

    return res.status(200).json({ siteViews, todayViews, likes, views });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load stats" });
  }
};
