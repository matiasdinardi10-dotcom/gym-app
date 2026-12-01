// Aviso push al alumno cuando el profe le carga la rutina.
// Lo llama SOLO el panel del profe, con su propio token de Supabase.
// La clave privada VAPID va en Vercel (Settings → Environment Variables → VAPID_PRIVATE_KEY), nunca en el repo.
const webpush = require('web-push');

const SB_URL = 'https://chbrespqluwlmzwhxjgi.supabase.co';
const SB_KEY = 'sb_publishable_-Jzgkul7Gt4p_dQEnrTXww_6n31yt_D'; // clave pública (la misma de app.html)
const PROFE_EMAIL = 'matiasdinardi10@gmail.com';
const VAPID_PUBLIC = 'BP9VFJoDqqVVDUxA6rtqCDVAx2gcQTKDlsjGx_DJA17xSwjVvog8pWPeUSEsGcn9vpzEu62Q9v2MEbeeodFjFso';

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'usar POST' });
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!priv) return res.status(500).json({ error: 'falta VAPID_PRIVATE_KEY en Vercel' });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'sin token' });
  const sb = (path, opts = {}) => fetch(SB_URL + path, { ...opts, headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(opts.headers || {}) } });

  // 1. ¿Es el profe? (Supabase valida el token)
  const u = await sb('/auth/v1/user');
  if (!u.ok) return res.status(401).json({ error: 'token inválido' });
  const user = await u.json();
  if (String(user.email || '').toLowerCase() !== PROFE_EMAIL) return res.status(403).json({ error: 'solo el profe' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const clienteId = parseInt(body && body.cliente_id, 10);
  const fecha = String((body && body.fecha) || '').slice(0, 10);
  const titulo = String((body && body.titulo) || 'Tu rutina está lista').slice(0, 80);
  const texto = String((body && body.texto) || 'Tu profe te cargó la rutina. ¡A entrenar!').slice(0, 160);
  if (!clienteId || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return res.status(400).json({ error: 'datos inválidos' });

  // 2. Suscripciones del alumno (RLS: el profe ve todas)
  const r = await sb('/rest/v1/push_subs?cliente_id=eq.' + clienteId + '&select=id,endpoint,p256dh,auth');
  if (!r.ok) return res.status(500).json({ error: 'no se pudo leer push_subs', detalle: (await r.text()).slice(0, 200) });
  const subs = await r.json();

  webpush.setVapidDetails('mailto:' + PROFE_EMAIL, VAPID_PUBLIC, priv);
  const payload = JSON.stringify({ title: titulo, body: texto, fecha, tag: 'rutina-' + fecha });
  let enviados = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
      enviados++;
    } catch (e) {
      // Suscripción vencida (el alumno desinstaló o sacó el permiso): se borra
      if (e && (e.statusCode === 404 || e.statusCode === 410)) await sb('/rest/v1/push_subs?id=eq.' + s.id, { method: 'DELETE' });
    }
  }
  return res.status(200).json({ ok: true, suscripciones: subs.length, enviados });
};
