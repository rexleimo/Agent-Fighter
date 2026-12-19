import assert from 'node:assert/strict';
import { createChallenge, loadDefender } from '../src/challenge.js';
import { strategyTemplate } from '../src/strategy-dsl.js';
import { parseReplay, serializeReplay } from '../src/replay.js';
import { createMatch } from '../src/engine.js';
import { projectileBox, overlap, hurtboxesFor } from '../src/combat.js';
import { MCP_TOOLS } from '../src/protocol.js';
import { createMCPHandler } from '../src/mcp/handler.js';


for (const side of ['a', 'b']) {
  const game = createMatch();
  const self = game.state[side];
  const other = side === 'a' ? 'b' : 'a';
  const shot = { owner: other, x: game.state[other].x, y: -116, w: 30, h: 40, vx: self.facing * -9, life: 100, delay: 3 };
  game.state.projectiles.push(shot);
  const eta = () => game.observations()[side].derived.incomingProjectileIn;
  let t = 1;
  while (t <= shot.life && !hurtboxesFor(self, 0).some(h =>
    overlap(projectileBox({ ...shot, x: shot.x + shot.vx * t }), h))) t++;
  assert.ok(t > 20 && t <= shot.life);
  assert.equal(eta(), t + shot.delay);
  shot.x += shot.vx * 10;
  assert.equal(eta(), t + shot.delay - 10);
  shot.life = 1;
  assert.equal(eta(), null);
  shot.life = 100;
  shot.y = -450;
  assert.equal(eta(), null);
}
const defender = loadDefender();
assert.equal(defender.name, 'RONIN');
assert.notEqual(defender.create(), defender.create(), 'each match gets its own RONIN memory');
const arena = createChallenge(defender);
const input = { strategy: strategyTemplate() };
assert.equal(arena.info.private, false);
assert.equal(MCP_TOOLS.filter((t) => t.name === 'challenge_agent').length, 1);
await assert.rejects(arena.fight({ ...input, seed: -1 }), /seed/);
await assert.rejects(arena.fight({ ...input, fighterId: 'none' }), /fighterId/);
await assert.rejects(arena.fight({ strategy: { rules: [] } }), /rules/);
const tape = serializeReplay({ matchId: 'arena', stage: 'stage_void', ticks: [] });
assert.equal(parseReplay(tape).stage, 'stage_void');
assert.equal(parseReplay('').stage, null);
const pending = arena.fight(input);
await assert.rejects(arena.fight(input), /擂台/);
const first = await pending;
assert.equal(first.match.b.name, 'RONIN');
const { ticks, ...summary } = await arena.fight(input, true);
assert.deepEqual(first, summary);
assert.equal(summary.ranked, false);
assert.equal(summary.match.fighters.a, summary.match.fighters.b);
assert.equal(ticks.at(-1).frames.at(-1).over, true);
assert.equal(ticks.length, first.result.ticks);
assert.equal(first.result.hpA, ticks.at(-1).frames.at(-1).a.hp);
assert.equal(first.result.hpB, ticks.at(-1).frames.at(-1).b.hp);
// The standalone example service must stay useful without a player account,
// and must never expose queue, registration, or personal league operations.
const examples = createMCPHandler({}, null, null, arena, true);
async function rpc(method, params = {}) {
  let reply;
  await examples({ method: 'POST', headers: {} }, {
    writeHead: (status) => assert.equal(status, 200),
    end: (body) => { reply = JSON.parse(body); },
  }, JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }));
  return reply;
}
const listed = (await rpc('tools/list')).result.tools;
assert.deepEqual(listed.map(t => t.name).sort(), [
  'challenge_agent', 'get_rules', 'get_strategy_template', 'list_fighters', 'validate_strategy',
]);
assert.equal((await rpc('tools/call', { name: 'join_queue' })).error.code, -32601);
const played = await rpc('tools/call', { name: 'challenge_agent', arguments: input });
assert.deepEqual(played.result.structuredContent, first);
console.log('PASS challenge: warnings, DSL, mirror, concurrency, replay, MCP examples and tool isolation');
