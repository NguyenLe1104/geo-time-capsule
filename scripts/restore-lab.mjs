// Offline snapshot of this local Compose project only. Never restore over a
// running database or a live MinIO volume. No passwords in command arguments.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { compose } from './lab-access.mjs';

const name = 'qa' + randomBytes(6).toString('hex');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 120000 }).trim();
const pg = (...args) => compose('exec', '-T', 'postgres', ...args);
const minio = compose('ps', '-q', 'minio');
assert.ok(/^[a-f0-9]{12,64}$/.test(minio));
const image = docker('inspect', '--format', '{{.Image}}', minio);
const services = ['api', 'worker', 'keycloak', 'minio'];
for (const service of services) assert.ok(compose('ps', '-q', service));
if (!process.argv.includes('--offline-lab')) throw Error('Pass --offline-lab for a brief interruption of the local lab.');
const databases = [
  ['capsule', ['users', 'capsules', 'unlocks', 'media', 'meetups', 'meetup_notes', 'meetup_recordings',
    'journeys', 'journey_stops', 'journey_entries', 'deleted_accounts', 'capsule_reports']],
  ['keycloak', ['user_entity', 'credential', 'realm', 'client']],
];
function fingerprint(database, tables) {
  const query = tables.map((table) =>
    "SELECT '" + table + "',count(*),md5(coalesce(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text)),'')) FROM " + table + ' t'
  ).join(' UNION ALL ');
  return pg('psql', '-U', 'capsule', '-d', database, '-XAt', '-c', query);
}
try {
  compose('stop', ...services);
  for (const [db, tables] of databases) {
    const destination = name + '_' + db;
    const file = '/tmp/' + destination + '.dump';
    const before = fingerprint(db, tables);
    pg('createdb', '-U', 'capsule', destination);
    try {
      pg('pg_dump', '-U', 'capsule', '-Fc', '-f', file, db);
      pg('pg_restore', '-U', 'capsule', '--exit-on-error', '-d', destination, file);
      assert.ok(before && before === fingerprint(destination, tables), 'restore digest mismatch');
      console.log(db + ': ' + tables.length + ' table counts and row digests matched.');
    } finally {
      pg('dropdb', '-U', 'capsule', destination);
      pg('rm', '-f', file);
    }
  }
  // Read-only source and temporary container storage for the restored copy.
  const count = docker('run', '--rm', '--network', 'none', '--volumes-from', minio + ':ro',
    '--entrypoint', 'sh', image, '-ec', [
      'mkdir /restore',
      'cd /data',
      'tar cf /tmp/media.tar .',
      'tar xf /tmp/media.tar -C /restore',
      'find . -type f -exec sha256sum {} \\; | sort > /tmp/before',
      'cd /restore',
      'find . -type f -exec sha256sum {} \\; | sort > /tmp/after',
      'cmp /tmp/before /tmp/after',
      'find ./capsules -name xl.meta | wc -l',
    ].join('\n'));
  assert.ok(Number(count) > 0, 'No media restored');
  console.log('MinIO snapshot restored in isolation and all file hashes matched, object metadata files: ' + count);
} finally {
  compose('up', '-d', '--no-deps', '--no-recreate', '--wait', '--wait-timeout', '180', ...services);
}
