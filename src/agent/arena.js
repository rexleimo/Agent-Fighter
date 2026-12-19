import { randomUUID } from 'node:crypto';
import { createChallenge, loadDefender } from '../challenge.js';
import { strategyTemplates } from '../strategy-dsl.js';
import { CONFIG } from '../rules.js';

// A single Dokploy Application runs the same policy locally. Compose keeps it
// in a separate service and sends only public match observations or DSL rules.
export async function openArena({ url, modulePath } = {}) {
  if (!url) {
    const defender = await loadDefender(modulePath);
    const arena = createChallenge(defender);
    return { ...arena, info: { ...arena.info, ready: true, mode: 'local' }, create: defender.create };
  }

  const info = { mode: 'service', ready: false, templates: strategyTemplates() };
  async function request(path, body, timeout = 2000) {
    const options = body ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    } : {};
    const response = await fetch(new URL(path, url), { ...options, signal: AbortSignal.timeout(timeout) });
    if (response.status === 204) return;
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Agent unavailable');
    return result;
  }
  async function refresh() {
    const identity = await request('/healthz');
    if (!identity.name || typeof identity.private !== 'boolean') throw new Error('Invalid agent identity');
    Object.assign(info, { name: identity.name, private: identity.private, ready: true });
  }
  await refresh();
  const timer = setInterval(() => refresh().catch(() => { info.ready = false; }), 3000);
  timer.unref();
  return {
    info,
    close: () => clearInterval(timer),
    fight({ strategy, fighterId, seed }, render = false) {
      return request('/fight', { input: { strategy, fighterId, seed }, render }, 15000);
    },
    create() {
      const id = randomUUID();
      const policy = async observation => {
        const reply = await request('/act', { id, observation }, CONFIG.TICK_MS);
        return reply.action;
      };
      // The service also expires abandoned sessions if this close is lost.
      policy.close = () => request('/finish', { id }).catch(() => {});
      return policy;
    },
  };
}

// Never register the operator as a player. Each live pairing gets its own
// policy memory, including when several tracks need a defender at once.
export function createSparringAgent(arena) {
  const { name, private: isPrivate } = arena.info;
  return {
    id: 'official_' + name.toLowerCase(), name, source: 'builtin',
    label: isPrivate ? '官方擂主' : '官方陪练', kind: 'rule', track: 'rule_only',
    rating: 1500, rd: 350, sigma: 0.06, defaultAction: 'block',
    team: ['quartz', 'volt', 'noct'], policy: arena.create(),
  };
}
