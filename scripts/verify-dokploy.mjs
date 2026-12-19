// Static Compose and rejection checks. Requires the Docker Compose CLI but
// no daemon, database, real credentials or private RONIN release.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadRonin } from '../src/agent/ronin.js';

const dummy = 'placeholder-ronin-value';
const manifest = execFileSync('docker', [
  'compose', '--project-name', 'afl-dokploy-check', '-f', 'docker-compose.dokploy.yml',
  'config', '--format', 'json',
], {
  encoding: 'utf8',
  env: {
    ...process.env, COMPOSE_DISABLE_ENV_FILE: '1',
    DATABASE_URL: 'postgresql://fixture:fixture@afl-db:5432/afl',
    BETTER_AUTH_SECRET: 'test-only', BETTER_AUTH_URL: 'https://game.example.org',
    AFL_RONIN_BUNDLE: dummy,
  },
});
assert.ok(!manifest.includes(dummy), 'Compose must only reference the name of the private variable');
const { services, networks, secrets } = JSON.parse(manifest);
assert.deepEqual(Object.keys(services).sort(), ['agent', 'app']);
const { app, agent } = services;
assert.deepEqual(Object.keys(app.networks).sort(), ['arena', 'dokploy-network']);
assert.equal(networks['dokploy-network'].external, true);
assert.equal(networks.arena.internal, true);
assert.deepEqual(Object.keys(agent.networks), ['arena']);
assert.equal(app.depends_on.agent.condition, 'service_healthy');
assert.equal(app.environment.AFL_AGENT_URL, 'http://agent:8790');
assert.equal(app.environment.PORT, '8787');
assert.ok(app.volumes.some(v => v.source === 'afl-data' && v.target === '/app/data'));
assert.ok(!app.secrets?.length && !app.ports?.length && !app.environment.AFL_RONIN_BUNDLE);
assert.ok(!agent.ports?.length && !agent.volumes?.length);
assert.deepEqual(agent.environment, { AFL_RONIN_SECRET_FILE: '/run/secrets/afl_ronin' });
assert.equal(agent.secrets[0].source, 'afl_ronin');
assert.equal(secrets.afl_ronin.environment, 'AFL_RONIN_BUNDLE');

const dir = mkdtempSync(join(tmpdir(), 'afl-fixture-'));
const file = join(dir, 'secret');
try {
  await assert.rejects(loadRonin(file), /AFL_RONIN_BUNDLE/);
  const wrongRelease = Buffer.from('export const createPolicy = () => () => "block"').toString('base64url');
  for (const input of ['', 'incomplete!', wrongRelease]) {
    writeFileSync(file, input);
    await assert.rejects(loadRonin(file), error =>
      error.message.includes('AFL_RONIN_BUNDLE') && (!input || !error.message.includes(input)));
  }
} finally {
  rmSync(file, { force: true });
  rmdirSync(dir);
}
console.log('PASS Dokploy service isolation, shared PostgreSQL network and private release checks');
