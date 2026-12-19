// Only the exhibition rooms and the public strategy playground run on Hobby.
// A warm instance may serve several sockets. League files are disposable.
import http from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { League } from '../src/league.js';
import { RoomManager } from '../src/rooms.js';
import { strategyTemplate } from '../src/strategy-dsl.js';
import { createChallenge, loadDefender } from '../src/challenge.js';
import { createMCPHandler } from '../src/mcp.js';
import { handlePublicRoutes } from '../src/http/public-routes.js';
import { createWsConnectionHandler } from '../src/http/realtime.js';
import { json, readBody, readJson } from '../src/http/shared.js';
import { applySecurityHeaders, BodyTooLargeError, createLimiters } from '../src/security.js';
import { attachWebSocketServer } from '../src/ws.js';

const league = new League({ dataDir: mkdtempSync(join(tmpdir(), 'afl-')) });
league.ensureHostedDemo(strategyTemplate());
const manager = new RoomManager(league);
const challenge = createChallenge(await loadDefender());
const examples = createMCPHandler(league, null, null, challenge, true);
const serverInfo = { name: 'Agent Fighting League', version: '0.14.1' };
const ctx = { league, manager, challenge, serverInfo, ROOT: process.cwd() };
const limiters = createLimiters();

// Keep the original paths for both raw HTTP and upgrades across rewrites.
function normalize(req) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/arena' && url.searchParams.has('aflPath')) {
    url.pathname = '/' + url.searchParams.get('aflPath');
    url.searchParams.delete('aflPath');
    req.url = url.pathname + url.search;
  }
  return url;
}

async function route(req, res) {
  const url = normalize(req);
  const path = url.pathname;
  applySecurityHeaders(req, res);
  if (path === '/healthz' || path === '/api/health') {
    return json(res, 200, { status: 'ok', version: serverInfo.version, accounts: false, demo: true });
  }
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress);
  const quota = limiters.global.check(ip);
  if (!quota.allowed) return json(res, 429, { error: '请求过于频繁' });
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' });
    return res.end();
  }
  if (path === '/api/setup/status') return json(res, 200, { needsSetup: false });
  if (path === '/challenge/mcp' || path === '/mcp') return examples(req, res, await readBody(req));
  if (path === '/api/challenge' && req.method === 'POST') {
    const input = await readJson(req);
    if (!input?.strategy) return json(res, 400, { error: '需要策略 JSON' });
    let fight;
    try {
      fight = await challenge.fight(input, true);
    } catch (err) {
      return json(res, 400, { error: err.message });
    }
    // A long fight has thousands of frames. Compress before the function proxy.
    if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return json(res, 200, fight);
    const body = gzipSync(JSON.stringify(fight), { level: 2 });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip',
      'Access-Control-Allow-Origin': '*', Vary: 'Accept-Encoding', 'Cache-Control': 'no-store' });
    return res.end(body);
  }
  if (await handlePublicRoutes(ctx, req, res, url, path)) return;
  if (path.startsWith('/api/me') || path.startsWith('/api/auth/') || path === '/api/setup') {
    return json(res, 503, { error: '免费试玩版仅开放观战和策略挑战，账号及排位暂未开放。' });
  }
  json(res, 404, { error: 'Not found' });
}

const server = http.createServer((req, res) => {
  route(req, res).catch((err) => {
    if (res.headersSent) return res.end();
    if (err instanceof BodyTooLargeError) return json(res, 413, { error: '请求过大' });
    console.error('[arena]', err.message);
    json(res, 500, { error: '游戏服务暂时不可用' });
  });
});
server.on('upgrade', normalize);
attachWebSocketServer(server, { pathPrefix: '/ws/spectate', onConnection: createWsConnectionHandler(ctx) });
export default server;
