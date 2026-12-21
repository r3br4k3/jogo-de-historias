import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

let server;
const realFetch = global.fetch;
test.before(async () => {
  process.env.NEXA_API_KEY = 'test-key';
  process.env.PORT = '0';
  global.fetch = async (url, options) => {
    if (url.endsWith('/v1/messages')) { const request = JSON.parse(options.body); assert.equal(request.model, 'nano-banana'); assert.match(request.system, /contos de fadas/i); return new Response(JSON.stringify({ content: [{ text: '<svg viewBox="0 0 1024 600"><rect width="1024" height="600" fill="#111"/></svg>' }] }), { status: 200, headers: { 'content-type': 'application/json' } }); }
    return realFetch(url, options);
  };
  const module = await import('../server.js');
  server = module.server;
  await once(server, 'listening');
});
test.after(() => server?.close());

test('POST /api/image retorna uma imagem SVG válida', async () => {
  const response = await fetch(`http://localhost:${server.address().port}/api/image`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'um castelo sob a lua' }) });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.match(body.url, /^data:image\/svg\+xml/);
  assert.match(decodeURIComponent(body.url), /<svg/);
});

test('POST /api/image rejeita cena vazia', async () => {
  const response = await fetch(`http://localhost:${server.address().port}/api/image`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: '' }) });
  assert.equal(response.status, 400);
});
