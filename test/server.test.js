// Le relais : clé ajoutée côté serveur, erreurs gardées (sans clé), coûts du mois par jour, pages de l'interface.
// OpenAI est simulé par un petit serveur local (OPENAI_BASE_URL) : aucun appel payant.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
let mock, app, base, seen = [];

const freePort = () => new Promise((r) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

before(async () => {
  mock = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seen.push({ url: req.url, auth: req.headers.authorization, body });
      res.setHeader('Content-Type', 'application/json');
      if (req.url.startsWith('/organization/costs')) {
        return res.end(JSON.stringify({ data: [
          { start_time: 1764547200, results: [{ amount: { value: 0.5 } }, { amount: { value: 0.25 } }] },
          { start_time: 1764633600, results: [{ amount: { value: 1 } }] },
        ] }));
      }
      if (body.includes('boum')) { res.statusCode = 400; return res.end(JSON.stringify({ error: { message: 'Incorrect API key provided: sk-proj-****abcd. Refusé.' } })); }
      res.end(JSON.stringify({ data: [{ b64_json: 'AAAA' }], usage: { output_tokens: 10 } }));
    });
  });
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  const port = await freePort();
  app = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', OPENAI_API_KEY: 'cle-test', OPENAI_ADMIN_KEY: 'admin-test', OPENAI_BASE_URL: `http://127.0.0.1:${mock.address().port}/` },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((r) => app.stdout.once('data', r));
  base = `http://127.0.0.1:${port}`;
});

after(() => { app?.kill(); mock?.close(); });

test('config : clés présentes, jamais leur valeur', async () => {
  const j = await (await fetch(base + '/api/config')).json();
  assert.equal(j.hasKey, true);
  assert.equal(j.hasAdmin, true);
  assert.equal(JSON.stringify(j).includes('cle-test'), false);
  assert.equal(JSON.stringify(j).includes('admin-test'), false);
});

test('relais : la clé est ajoutée côté serveur, le succès est noté', async () => {
  const r = await fetch(base + '/api/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: 'chat' }) });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).data[0].b64_json, 'AAAA');
  const last = seen.at(-1);
  assert.equal(last.url, '/images/generations');
  assert.equal(last.auth, 'Bearer cle-test');
  const j = await (await fetch(base + '/api/config')).json();
  assert.ok(j.relay.lastOk > 0);
});

test('relais : une erreur est renvoyée telle quelle et gardée sans la clé', async () => {
  const r = await fetch(base + '/api/responses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: 'boum' }) });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error.message, /Incorrect API key/);
  const j = await (await fetch(base + '/api/config')).json();
  assert.equal(j.relay.lastError.status, 400);
  assert.match(j.relay.lastError.message, /\[clé masquée\]/);
  assert.equal(j.relay.lastError.message.includes('sk-'), false);
  assert.equal(j.relay.failures, 1);
});

test('coûts du mois : total et montant par jour', async () => {
  const j = await (await fetch(base + '/api/costs')).json();
  assert.equal(j.available, true);
  assert.equal(j.total, 1.75);
  assert.deepEqual(j.days.map((d) => d.amount), [0.75, 1]);
  assert.equal(seen.at(-1).auth, 'Bearer admin-test');
});

test('pages : route inconnue de l’API en 404, méthode refusée, sortie du dossier interdite', async () => {
  assert.equal((await fetch(base + '/api/inconnue')).status, 404);
  assert.equal((await fetch(base + '/studio', { method: 'DELETE' })).status, 405);
  assert.equal((await fetch(base + '/fichier-absent.js')).status, 404);
  assert.notEqual((await fetch(base + '/..%2fserver.js')).status, 200);
});
