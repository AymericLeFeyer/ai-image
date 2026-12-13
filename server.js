// Serveur sans dépendance : sert l'interface compilée (dist/) et relaie les appels à OpenAI en ajoutant la clé
// lue dans l'environnement (OPENAI_API_KEY), pour qu'elle ne passe jamais par le navigateur.
// Il ne garde rien sur disque : sessions et images restent dans le navigateur (IndexedDB). En mémoire seulement,
// l'état du relais (dernier appel réussi, dernière erreur) pour la barre latérale.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const KEY = (process.env.OPENAI_API_KEY || '').trim();
const ADMIN = (process.env.OPENAI_ADMIN_KEY || '').trim();
// optionnelle : autre adresse compatible (tests, mandataire) ; par défaut l'API d'OpenAI
const OPENAI = (process.env.OPENAI_BASE_URL || '').trim().replace(/\/+$/, '') || 'https://api.openai.com/v1';
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

/** Retire d'un message tout ce qui ressemble à une clé (OpenAI cite parfois la clé masquée). */
const redact = (s) => String(s).replace(/\b(sk|sess)-[\w*.-]+/g, '[clé masquée]').slice(0, 500);

/** État du relais depuis le démarrage du serveur (jamais la clé) : dernier appel réussi, dernière erreur, compteurs. */
const relay = { since: Date.now(), calls: 0, failures: 0, lastOk: null, lastError: null };
const fail = (message, status) => { relay.failures++; relay.lastError = { message: redact(message), status: status ?? null, at: Date.now() }; };
/** Dernière consultation des coûts (clé admin). */
const costs = { at: null, error: null };

const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

async function proxy(req, res, target) {
  if (!KEY) return send(res, 503, { error: { message: "OPENAI_API_KEY n'est pas définie sur le serveur (variable d'environnement de la stack)." } });
  relay.calls++;
  try {
    const headers = { Authorization: 'Bearer ' + KEY };
    if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];
    const r = await fetch(target, { method: 'POST', headers, body: Readable.toWeb(req), duplex: 'half' });
    const type = r.headers.get('content-type') || 'application/json';
    if (!r.ok) {
      // une erreur est courte : on la lit pour garder son message, puis on la renvoie telle quelle
      const body = await r.text();
      let message = 'HTTP ' + r.status;
      try { message = JSON.parse(body).error?.message || message; } catch { /* pas du JSON */ }
      fail(message, r.status);
      res.writeHead(r.status, { 'Content-Type': type });
      return res.end(body);
    }
    relay.lastOk = Date.now();
    res.writeHead(r.status, { 'Content-Type': type });
    Readable.fromWeb(r.body).pipe(res);
  } catch (e) {
    fail('Relais OpenAI impossible : ' + e.message);
    send(res, 502, { error: { message: 'Relais OpenAI impossible : ' + e.message } });
  }
}

/** Dépenses réelles du mois (API Costs d'OpenAI, clé admin) : total et montant par jour. */
async function monthCosts(res) {
  if (!ADMIN) return send(res, 200, { available: false });
  try {
    const d = new Date();
    const start = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000);
    const r = await fetch(`${OPENAI}/organization/costs?start_time=${start}&bucket_width=1d&limit=31`, { headers: { Authorization: 'Bearer ' + ADMIN } });
    const j = await r.json();
    if (!r.ok) {
      costs.error = redact(j.error?.message || 'HTTP ' + r.status);
      return send(res, 200, { available: true, error: costs.error });
    }
    let total = 0;
    const days = [];
    for (const b of j.data || []) {
      let amount = 0;
      for (const x of b.results || []) amount += +x.amount?.value || 0;
      total += amount;
      days.push({ start: (b.start_time || 0) * 1000, amount });
    }
    costs.at = Date.now();
    costs.error = null;
    send(res, 200, { available: true, total, days });
  } catch (e) {
    costs.error = redact(e.message);
    send(res, 200, { available: true, error: costs.error });
  }
}

async function serveFile(res, file) {
  const buf = await readFile(file);
  // les fichiers compilés portent une empreinte dans leur nom : ils peuvent rester longtemps en cache
  const cache = file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': cache });
  res.end(buf);
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (p === '/api/config') return send(res, 200, { hasKey: !!KEY, hasAdmin: !!ADMIN, relay, costs });
  if (p === '/api/costs') return monthCosts(res);
  if (req.method === 'POST' && (p === '/api/images/generations' || p === '/api/images/edits' || p === '/api/responses')) return proxy(req, res, OPENAI + p.slice(4));
  if (p.startsWith('/api/')) return send(res, 404, { error: { message: 'Introuvable' } });
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: { message: 'Méthode non autorisée' } });
  let file;
  try { file = path.normalize(path.join(DIST, decodeURIComponent(p))); } catch { return send(res, 400, { error: { message: 'Chemin invalide' } }); }
  if (!file.startsWith(DIST)) return send(res, 403, { error: { message: 'Interdit' } });
  try {
    if ((await stat(file)).isFile()) return await serveFile(res, file);
  } catch { /* pas un fichier : une page de l'interface */ }
  // pages de l'interface (/studio…) : la page unique ; un fichier manquant (avec extension) reste une 404
  if (path.extname(p)) return send(res, 404, { error: { message: 'Introuvable' } });
  try { await serveFile(res, path.join(DIST, 'index.html')); }
  catch { send(res, 500, { error: { message: 'Interface absente : lance « npm run build ».' } }); }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, HOST, () => console.log(`ai-image sur http://${HOST}:${PORT} — clé API : ${KEY ? 'définie' : 'MANQUANTE'}${ADMIN ? ' (clé admin définie)' : ''}`));
}
