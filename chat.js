const hits = new Map();

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST.' });
  if (!process.env.API_KEY) return res.status(500).json({ error: 'API_KEY belum diisi di Vercel.' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 6) return res.status(429).json({ error: 'Terlalu cepat. Tunggu 1 menit.' });
  hits.set(ip, [...recent, now]);

  const messages = (Array.isArray(req.body?.messages) ? req.body.messages : [])
    .filter(m => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string')
    .slice(-12)
    .map(m => ({ role: m.role, content: m.content.slice(0, 8000) }));
  if (!messages.length) return res.status(400).json({ error: 'Pesan kosong.' });

  const base = process.env.BASE_URL || 'https://bansos.gratis/v1';
  try {
    const r = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.API_KEY },
      body: JSON.stringify({
        model: process.env.MODEL || 'claude-fable-5.2',
        messages: [{ role: 'system', content: 'Kamu KenzV1, asisten AI di website KenzAI. KenzV1 berjalan di atas model AI pihak ketiga; jangan mengaku model buatan sendiri atau manusia. Jawab dalam bahasa pengguna, jelas dan ringkas.' }, ...messages]
      })
    });
    const data = await r.json().catch(() => ({}));
    const reply = data.choices?.[0]?.message?.content;
    if (!r.ok || !reply) return res.status(502).json({ error: `Server model bermasalah (${r.status}). Coba lagi.` });
    res.status(200).json({ reply });
  } catch {
    res.status(502).json({ error: 'Server model tidak bisa dihubungi. Coba lagi.' });
  }
};
