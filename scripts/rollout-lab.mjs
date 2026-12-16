// Exercise the previous/new image against the additive lab migration, with
// no published ports. Never route real traffic to an older authorization policy.
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { compose } from './lab-access.mjs';

const name = 'canary-' + randomBytes(6).toString('hex');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const api = compose('ps', '-q', 'api');
const project = 'geo-time-capsule';
assert.ok(api && docker('inspect', '--format', '{{index .Config.Labels "com.docker.compose.project"}}', api) === project);
const image = (tag) => docker('image', 'inspect', '--format', '{{.Id}}', 'geo-time-capsule-backend:' + tag);
const previous = image('before-release-36'), current = image('local');
assert.notEqual(previous, current);
const env = JSON.parse(docker('inspect', '--format', '{{json .Config.Env}}', api));
const values = Object.fromEntries(env.filter((line) => /^(DATABASE_URL|OIDC_ISSUER|OIDC_JWKS_URL|REDIS_GEO_URL)=/.test(line))
  .map((line) => [line.split('=')[0], line.slice(line.indexOf('=') + 1)]));
for (const version of [previous, current, previous, current]) {
  execFileSync('docker', ['run', '-d', '--name', name, '--network', project + '_default',
    ...Object.keys(values).flatMap((key) => ['-e', key]), version, 'api'], { env: { ...process.env, ...values } });
  try {
    await delay(1500);
    docker('exec', name, 'wget', '-qO-', 'http://localhost:8080/readyz');
    const page = docker('exec', name, 'sh', '-c', 'wget -qO- http://localhost:8080/privacy || true');
    assert.equal(page.includes('Geo Time Capsule'), version === current);
    console.log('Ready ' + version.slice(0, 19) + (version === current ? ' new' : ' previous'));
  } finally {
    docker('rm', '-f', name);
  }
}
