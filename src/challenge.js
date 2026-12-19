import path from 'node:path';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setImmediate } from 'node:timers/promises';
import { createMatch, safePolicy } from './engine.js';
import { createDuelist } from './ai/duelist.js';
import { isValidFighter } from './fighters.js';
import { selectStage } from './stages.js';
import { policyFromStrategy, strategyHash, strategyTemplates } from './strategy-dsl.js';

// Only the operator can supply a policy module. Requests contain declarative
// rules only. Never package the module in the web tree or the public repo.
export async function loadDefender(file) {
  const mounted = '/app/private/champion.mjs';
  if (!file && existsSync(mounted)) file = mounted;
  if (!file) return { name: 'Duelist', private: false, create: () => createDuelist('rushdown') };
  if (!path.isAbsolute(file)) throw new Error('AFL_CHAMPION_MODULE must be an absolute path');
  return privateDefender(await import(pathToFileURL(file).href));
}

export function privateDefender(mod) {
  if (typeof mod.createPolicy !== 'function') throw new Error('Invalid champion module');
  if (typeof mod.createPolicy() !== 'function') throw new Error('Champion must create a synchronous policy');
  return { name: 'RONIN', private: true, create: mod.createPolicy };
}

export function createChallenge(defender) {
  const { name, private: isPrivate } = defender;
  const templates = strategyTemplates();
  let running = false;
  async function fight({ strategy, fighterId = 'quartz', seed = 3425 }, render = false) {
    if (!isValidFighter(fighterId)) throw new Error('Unknown fighterId');
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Invalid seed');
    const { policy, strategy: normalized } = policyFromStrategy(strategy);
    if (running) throw new Error('擂台正在结算，请稍后重试');
    running = true;
    try {
      const version = strategyHash(normalized);
      const matchId = 'challenge_' + version + '_' + fighterId + '_' + seed;
      const fighters = { a: fighterId, b: fighterId };
      const stage = selectStage({ fighterA: fighterId, fighterB: fighterId, seed }).id;
      const game = createMatch({ seed, matchId, fighters });
      const opponent = defender.create();
      const ticks = [];
      const stats = { a: { hits: 0, parries: 0 }, b: { hits: 0, parries: 0 } };
      while (!game.over) {
        const { a, b } = game.observations();
        const actions = { a: safePolicy(policy, a), b: safePolicy(opponent, b) };
        const { frames, events } = game.advance(actions.a, actions.b);
        for (const e of events) {
          if (e.type === 'hit') stats[e.by].hits++;
          if (e.type === 'parry') stats[e.by].parries++;
        }
        if (render) ticks.push({ frames, events, actions });
        // Keep live spectator sockets responsive during long defensive bouts.
        if (game.tick % 8 === 0) await setImmediate();
      }
      const match = { matchId, seed, stage, fighters, a: { name: normalized.name, fighterId }, b: { name, fighterId } };
      return { match, version, ranked: false, stats, result: game.result, ...(render ? { ticks } : {}) };
    } finally {
      running = false;
    }
  }
  return { info: { name, private: isPrivate, templates }, fight };
}
