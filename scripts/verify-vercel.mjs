// node scripts/verify-vercel.mjs <prepared directory or deployed https URL>
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';

async function verify(target) {
  let server;
  let origin = target;
  if (!target.startsWith('https://')) {
    process.chdir(target);
    const entry = await import(pathToFileURL(resolve('api/arena.js')));
    server = entry.default;
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  const endpoint = path => server ? '/api/arena?aflPath=' + path.slice(1) : path;
  const request = async (path, body) => {
    const r = await fetch(origin + path, {
      signal: AbortSignal.timeout(25000),
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    assert.equal(r.status, 200, path + ' returned ' + r.status);
    return r;
  };
  const get = async (path, body) => (await request(endpoint(path), body)).json();
  const health = await get('/healthz');
  assert.equal(health.status, 'ok');
  console.log('Health', health.version);
  const html = server ? readFileSync('public/index.html', 'utf8') : await (await request('/challenge')).text();
  const entry = html.match(/src="(\/app\/[^"]+.js)"/)?.[1];
  assert.ok(entry);
  const script = server ? readFileSync('public' + entry) : await (await request(entry)).arrayBuffer();
  assert.ok(script.byteLength > 10000);
  const state = await get('/api/state');
  assert.ok(state.rooms.length >= 2);
  assert.equal(state.fighters.length, 16);
  console.log('Client', entry, state.rooms.length, 'rooms', state.fighters.length, 'fighters');
  const arena = await get('/api/challenge');
  assert.equal(arena.name, 'RONIN');
  assert.equal(arena.private, false);
  const args = { strategy: arena.templates.balanced, fighterId: 'quartz' };
  const duel = await get('/api/challenge', args);
  assert.equal(duel.ticks.at(-1).frames.at(-1).over, true);
  const rpc = await get('/challenge/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'challenge_agent', arguments: args } });
  assert.deepEqual(rpc.result.structuredContent.result, duel.result);
  console.log('Challenge and MCP agree', duel.result.ticks, 'ticks');
  await new Promise((ok, fail) => {
    const ws = new WebSocket(origin.replace(/^http/, 'ws') + endpoint('/ws/spectate'));
    const timer = setTimeout(() => fail(new Error('Spectator timeout')), 15000);
    let hello = false;
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.type === 'hello') hello = msg.rooms.length >= 2;
      if (hello && msg.type === 'tick' && msg.frames.length) {
        console.log('WebSocket live', msg.frames.length, 'frames');
        clearTimeout(timer);
        ws.close();
        ok();
      }
    };
    ws.onerror = () => fail(new Error('WebSocket failed'));
  });
  server?.close();
}

verify(process.argv[2].replace(/\/$/, '')).then(() => process.exit(0), e => {
  console.error(e.message);
  process.exit(1);
});
