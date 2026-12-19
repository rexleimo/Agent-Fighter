// Private Compose service. It has no player credentials, database or public port.
import { createChallenge, loadDefender } from '../challenge.js';
import { safePolicy } from '../engine.js';
import { loadRonin } from './ronin.js';

const defender = process.env.AFL_RONIN_SECRET_FILE
  ? await loadRonin(process.env.AFL_RONIN_SECRET_FILE)
  : await loadDefender(process.env.AFL_CHAMPION_MODULE);
const arena = createChallenge(defender);
const sessions = new Map();
const identity = { name: defender.name, private: defender.private };

// Discard abandoned matches too, including after an app restart.
setInterval(() => {
  for (const [id, session] of sessions) {
    if (Date.now() - session.lastSeen > 60000) sessions.delete(id);
  }
}, 15000).unref();

function act({ id, observation }) {
  if (typeof id !== 'string' || !observation?.self) throw new Error('Invalid observation');
  let session = sessions.get(id);
  if (!session) {
    session = { policy: defender.create() };
    sessions.set(id, session);
  }
  session.lastSeen = Date.now();
  return { action: safePolicy(session.policy, observation) };
}

export const server = Bun.serve({
  hostname: process.env.AFL_AGENT_BIND || '127.0.0.1',
  port: Number(process.env.AFL_AGENT_PORT ?? 8790),
  maxRequestBodySize: 2 * 1024 * 1024,
  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/healthz' && request.method === 'GET') return Response.json(identity);
    if (request.method !== 'POST') return new Response(null, { status: 404 });
    try {
      const body = await request.json();
      if (path === '/fight') return Response.json(await arena.fight(body.input, body.render === true));
      if (path === '/act') return Response.json(act(body));
      if (path === '/finish') {
        sessions.delete(body.id);
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 404 });
    } catch (error) {
      return Response.json({ error: error.message }, { status: 400 });
    }
  },
});
console.log('[afl] Agent ready:', defender.name, '· direct challenges and live sparring');
