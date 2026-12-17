import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const realm = JSON.parse(readFileSync(new URL('../../infra/keycloak/realm.json', import.meta.url), 'utf8'));
const template = realm.users.find(user => user.username === 'alice');
for (let i = 1; i <= 100; i++) {
  const username = 'load' + i;
  realm.users.push({
    ...template, id: randomUUID(), username, firstName: 'Load', lastName: String(i),
    email: username + '@example.test',
  });
}

const folder = new URL('../../.artifacts/load/', import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL('realm.json', folder), JSON.stringify(realm), { mode: 0o600 });
