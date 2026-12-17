// Base compartida de X limpio: guarda datos públicos de cuentas de X (país, fecha de
// creación, cambios de @) para que varios dispositivos no tengan que consultarlos de nuevo.
// No guarda nada personal: ni a quién sigue cada uno ni las cuentas permitidas.

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-limpio-clave',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-max-age': '86400'
};

const MAX_LECTURA = 90;    // D1 acepta hasta 100 parámetros por consulta
const MAX_ESCRITURA = 200;
const MAX_CUERPO = 100 * 1024;   // bytes
const TOLERANCIA_RELOJ = 5 * 60000; // un dato no puede venir "del futuro" más que esto

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

const handleValido = (h) => /^[a-z0-9_]{1,20}$/.test(h);

function iguales(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

// Solo campos públicos y con tipos correctos
export function limpiar(e, ahora = Date.now()) {
  if (!e || typeof e !== 'object') return null;
  const pt = Number(e.pt);
  if (!Number.isFinite(pt) || pt <= 0 || pt > ahora + TOLERANCIA_RELOJ) return null;
  const d = { p: typeof e.p === 'string' ? e.p.slice(0, 60) : '', pt: Math.round(pt), v: 3 };
  for (const k of ['c', 'n', 'nl']) {
    const n = Number(e[k]);
    if (e[k] !== undefined && e[k] !== null && Number.isFinite(n)) d[k] = n;
  }
  if (typeof e.via === 'string') d.via = e.via.slice(0, 80);
  if (typeof e.vpn === 'boolean') d.vpn = e.vpn;
  return d;
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url);
    if (url.pathname === '/') return json({ ok: true, servicio: 'limpio-base' });
    if (!env.CLAVE || !iguales(req.headers.get('x-limpio-clave') || '', env.CLAVE)) {
      return json({ error: 'clave' }, 401);
    }
    if (url.pathname !== '/cuentas') return json({ error: 'ruta' }, 404);

    if (req.method === 'GET') {
      const handles = [...new Set((url.searchParams.get('h') || '').toLowerCase().split(','))]
        .filter(handleValido).slice(0, MAX_LECTURA);
      if (!handles.length) return json({ cuentas: {} });
      const marcas = handles.map(() => '?').join(',');
      const { results } = await env.DB
        .prepare(`SELECT handle, datos FROM cuentas WHERE handle IN (${marcas})`)
        .bind(...handles).all();
      const cuentas = {};
      for (const r of results || []) {
        try { cuentas[r.handle] = JSON.parse(r.datos); } catch (_) { /* fila rota */ }
      }
      return json({ cuentas });
    }

    if (req.method === 'POST') {
      const largo = Number(req.headers.get('content-length') || 0);
      if (largo > MAX_CUERPO) return json({ error: 'muy grande' }, 413);
      let texto;
      try { texto = await req.text(); } catch (_) { return json({ error: 'cuerpo' }, 400); }
      if (texto.length > MAX_CUERPO) return json({ error: 'muy grande' }, 413);
      let cuerpo;
      try { cuerpo = JSON.parse(texto); } catch (_) { return json({ error: 'json' }, 400); }
      const entradas = Object.entries((cuerpo && cuerpo.cuentas) || {}).slice(0, MAX_ESCRITURA);
      const consultas = [];
      for (const [h0, e] of entradas) {
        const h = String(h0).toLowerCase();
        if (!handleValido(h)) continue;
        const d = limpiar(e);
        if (!d) continue;
        consultas.push(env.DB.prepare(
          'INSERT INTO cuentas (handle, datos, pt) VALUES (?1, ?2, ?3) ' +
          'ON CONFLICT(handle) DO UPDATE SET datos = excluded.datos, pt = excluded.pt ' +
          // un país vacío nunca pisa uno conocido
          "WHERE excluded.pt > cuentas.pt AND (json_extract(excluded.datos, '$.p') != '' OR json_extract(cuentas.datos, '$.p') = '')"
        ).bind(h, JSON.stringify(d), d.pt));
      }
      if (consultas.length) await env.DB.batch(consultas);
      return json({ ok: true, recibidas: consultas.length });
    }

    return json({ error: 'método' }, 405);
  }
};
