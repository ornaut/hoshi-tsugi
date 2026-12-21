const origins = new Set(['https://ornaut.github.io', 'capacitor://localhost']);
const upsert = `INSERT INTO scores(stage, player, chain, pearls, combo) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(stage, player) DO UPDATE SET
    chain = CASE WHEN excluded.ratio > scores.ratio THEN excluded.chain ELSE scores.chain END,
    pearls = CASE WHEN excluded.ratio > scores.ratio THEN excluded.pearls ELSE scores.pearls END,
    combo = MAX(scores.combo, excluded.combo)`;

export default {
  async fetch(request, { DB }) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    const headers = { 'Cache-Control': 'no-store', 'Vary': 'Origin' };
    const reply = (body, status = 200) => Response.json(body, { status, headers });
    if (origin && !origins.has(origin)) return reply({}, 403);
    if (origin) headers['Access-Control-Allow-Origin'] = origin;
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...headers,
        'Access-Control-Allow-Methods': 'GET, PUT', 'Access-Control-Allow-Headers': 'Authorization, Content-Type' } });
    }
    const match = /^\/stages\/([1-9]\d{0,2})$/.exec(url.pathname);
    if (!match || Number(match[1]) > 264) return reply({}, 404);
    const stage = Number(match[1]);
    const token = request.headers.get('authorization')?.match(/^Bearer ([a-f\d]{32})$/)?.[1];
    if (!token) return reply({}, 401);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    const player = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
    if (request.method === 'PUT') {
      const score = await request.json().catch(() => null);
      const { peakChain, peakPearls, maxCombo } = score ?? {};
      if (![peakChain, peakPearls, maxCombo].every(n => Number.isInteger(n) && n >= 0 && n <= 1000000)
        || peakPearls < 1 || maxCombo < peakChain) return reply({}, 400);
      await DB.prepare(upsert).bind(stage, player, peakChain, peakPearls, maxCombo).run();
      return reply({ saved: true });
    }
    if (request.method !== 'GET') return reply({}, 405);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return reply({}, 400);
    const [count, own, page] = await DB.batch([
      DB.prepare('SELECT COUNT(*) AS total FROM scores WHERE stage = ?').bind(stage),
      DB.prepare(`SELECT 1 + (SELECT COUNT(*) FROM scores b WHERE b.stage = a.stage AND b.ratio > a.ratio) AS rank
        FROM scores a WHERE stage = ? AND player = ?`).bind(stage, player),
      DB.prepare(`SELECT RANK() OVER (ORDER BY ratio DESC) AS rank, substr(player, 1, 8) AS label,
        player = ? AS mine, chain, pearls, combo FROM scores WHERE stage = ?
        ORDER BY ratio DESC, player LIMIT 25 OFFSET ?`).bind(player, stage, offset),
    ]);
    return reply({ total: count.results[0].total, own: own.results[0]?.rank ?? null, rows: page.results });
  },
};
