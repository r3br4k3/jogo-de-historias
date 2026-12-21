import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

let server;
const realFetch = global.fetch;
test.before(async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.PORT = '0';
  global.fetch = async (url, options) => {
    if (url.includes('generativelanguage.googleapis.com')) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'aGVsbG8=' } }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    return realFetch(url, options);
  };
  const module = await import('../server.js');
  server = module.server;
  await once(server, 'listening');
});
test.after(() => server?.close());

test('POST /api/image retorna uma imagem raster válida', async () => {
  const response = await fetch(`http://localhost:${server.address().port}/api/image`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'um castelo sob a lua' }) });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.match(body.url, /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/);
});

test('POST /api/image rejeita cena vazia', async () => {
  const response = await fetch(`http://localhost:${server.address().port}/api/image`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: '' }) });
  assert.equal(response.status, 400);
});
