// Run with Bun on its own or inside the Compose app container. No account
// database, existing league state or public network connection is needed.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { openArena } from '../src/agent/arena.js';
import { League } from '../src/league.js';
import { RoomManager } from '../src/rooms.js';
import { strategyTemplate } from '../src/strategy-dsl.js';

const arena = await openArena({ url: process.env.AFL_AGENT_URL });
const dataDir = mkdtempSync(join(tmpdir(), 'afl-resident-'));
const league = new League({ dataDir });
const manager = new RoomManager(league, arena);
// Drive the matchmaker ourselves so the waiting thresholds are deterministic.
manager.shutdown();

function player(name) {
  const { token } = league.registerAgent({
    playerId: name, name, source: 'hosted', team: ['ember', 'tide', 'prism'],
  });
  league.submitStrategy({ token, strategy: strategyTemplate(), autoRequeue: false });
  return league.agentByToken(token);
}
const roomOf = agent => manager.rooms.get(manager.agentRoom.get(agent.id));
async function play(room) {
  const c = room.current;
  clearTimeout(c.timer);
  while (!c.finished) {
    assert.ok(c.match.tick < 601);
    room.openTick();
    clearTimeout(c.timer);
    for (let i = 0; c.pending.b === null && i < 100; i++) await wait(2);
    assert.ok(c.pending.b, 'defender must return a live decision');
    room.resolveTick();
    clearTimeout(c.timer);
  }
  return league.getMatchResult(c.matchId);
}

try {
  const { name, ready, mode } = arena.info;
  assert.ok(ready);
  assert.equal(name, 'RONIN');
  assert.equal(arena.info.private, false);
  const direct = await arena.fight({ strategy: strategyTemplate() });
  assert.equal(direct.match.b.name, name);
  assert.equal(direct.ranked, false);

  const solo = player('solo');
  manager.enqueue({ agent: solo });
  manager.matchmake();
  assert.equal(roomOf(solo), undefined);
  manager.waiting[0].joinedAt -= 3100;
  manager.matchmake();
  const single = roomOf(solo);
  assert.equal(single.bAgent.name, name);
  assert.equal(single.pairing, 'sparring');
  clearTimeout(single.current.timer);

  const team = player('team');
  manager.enqueue({ agent: team, format: 'team' });
  manager.waiting[0].joinedAt -= 4000;
  manager.matchmake();
  assert.equal(roomOf(team), undefined);
  manager.waiting[0].joinedAt -= 4100;
  manager.matchmake();
  const triple = roomOf(team);
  clearTimeout(triple.current.timer);
  assert.equal(triple.bAgent.name, name);
  assert.notEqual(triple.bAgent.policy, single.bAgent.policy);
  triple.openTick();
  clearTimeout(triple.current.timer);
  for (let i = 0; triple.current.pending.b === null && i < 100; i++) await wait(2);
  assert.ok(triple.current.pending.b);
  await triple.bAgent.policy.close?.();

  const row = await play(single);
  assert.equal(row.b.name, name);
  assert.equal(row.b.official, true);
  assert.equal(row.practice, true);
  assert.equal(row.ranked, false);
  assert.ok(row.decisions.b.decisions > 0);
  assert.equal(row.decisions.b.fallback, 0);
  assert.equal(row.decisions.b.timeouts, 0);
  assert.equal(solo.rating, 1500);
  assert.equal(solo.matches, 0);
  assert.equal(solo.practiceMatches, 1);
  assert.ok(league.getReplay(row.matchId));
  const rival = player('rival');
  manager.enqueue({ agent: solo });
  manager.waiting[0].joinedAt -= 9000;
  manager.enqueue({ agent: rival });
  manager.matchmake();
  assert.equal(roomOf(solo).pairing, 'rating');
  assert.equal(roomOf(solo).bAgent.id, rival.id);
  console.log('PASS', mode, name, 'challenge, live solo, team, isolated decisions, replay, ladder and player priority');
} finally {
  manager.shutdown();
  arena.close?.();
  rmSync(dataDir, { recursive: true, force: true });
}
