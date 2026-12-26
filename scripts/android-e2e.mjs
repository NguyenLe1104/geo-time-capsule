import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { exerciseAlerts } from './android-e2e/alerts.mjs';
import { android, checkFlags } from './android-e2e/device.mjs';
import { login, request } from './smoke.mjs';
import { smokeJourneys } from './smoke-journeys.mjs';

const id = randomUUID().slice(0, 8);
const dir = join('.artifacts', 'android-e2e', id);
mkdirSync(dir, { recursive: true });
const report = { id, started: new Date(), steps: [] };
console.log('Lab artifacts', dir);
let ui;
async function step(name, action, screenshot = false) {
  const result = { name, status: 'FAIL' };
  const start = Date.now();
  try {
    await action();
    result.status = 'PASS';
  } catch (error) {
    // ADB commands, HTTP errors and assertion payloads may carry private data.
    result.reason = error.code === 'ERR_ASSERTION' ? 'assertion' : error.message === 'UI timeout' ? 'UI timeout' : 'tool or network';
    const source = error.stack?.match(/scripts[\\/](?:android-e2e[\\/])?[\w.-]+\.mjs:\d+:\d+/);
    if (source) result.at = source[0];
    if (screenshot) {
      try { ui.capture(name + '-failure'); } catch { /* Do not mask the first failure. */ }
    }
    process.exitCode = 1;
    throw error;
  } finally {
    result.ms = Date.now() - start;
    report.steps.push(result);
    writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(result.status, name, result.reason ?? '', result.at ?? '');
  }
}

const center = { latitude: 16.061, longitude: 108.227 };
const far = { ...center, latitude: center.latitude + 0.006 };
const title = 'QA' + id;
const note = 'Note' + id;
const invitation = {
  id: randomUUID(), code: randomUUID(), title: 'Invite' + id, message: 'Opened' + id,
  center, radius_m: 100, visibility: 'private', discovery_mode: 'pin',
  expected_username: 'bob', unlock_at: new Date(Date.now() - 60000).toISOString(),
};

async function signIn(account) {
  await ui.tap('Đăng nhập');
  const chrome = item => item.package === 'com.android.chrome';
  await ui.see(item => chrome(item) && /^(http:\/\/)?localhost:18081(\/|$)/.test(item.text));
  const username = item => chrome(item) && item.class === 'android.widget.EditText' && item.password === 'false';
  await ui.tap(username);
  // Chrome can restore a previous username after an interrupted login.
  const field = await ui.see(item => username(item) && item.focused === 'true');
  if (field.text !== account) {
    if (field.text) {
      ui.shell('input', 'keyevent', 'KEYCODE_MOVE_END', ...Array(64).fill('KEYCODE_DEL'));
    }
    ui.type(account);
  }
  await ui.see(item => username(item) && item.text === account && item.focused === 'true');
  ui.key('TAB');
  await ui.see(item => chrome(item) && item.password === 'true' && item.focused === 'true');
  ui.type('capsule-demo');
  ui.key('ENTER');
  await ui.see('@' + account, 30000);
}

async function signOut() {
  await ui.tap('Trang chủ');
  await ui.scrollTo('Hồ sơ và cài đặt', true);
  await ui.tap('Hồ sơ và cài đặt');
  await ui.scrollTo('Đăng xuất');
  await ui.tap('Đăng xuất');
  await ui.see('Đăng nhập', 30000);
}

async function claim(code, expected) {
  // A clipped invitation row can overlap the floating create button.
  await ui.scrollTo('Hẹn mở ở hai nơi');
  await ui.tap('Nhận lời mời');
  await ui.tap(item => item.class === 'android.widget.EditText' && item.label.includes('lời mời'));
  ui.type(code);
  if (ui.shell('dumpsys', 'input_method').includes('mInputShown=true')) ui.key('BACK');
  await ui.tap(item => item.label === 'Nhận lời mời' && item.clickable === 'true');
  await ui.see(expected);
}

async function run() {
  await step('lab', async () => {
    checkFlags(process.argv.slice(2));
    ui = android(dir);
    await request(null, '/readyz');
    await request(null, '/v1/inbox', undefined, 401);
    report.apk = ui.preflight();
    await ui.see('Đăng nhập');
  });
  let alice, bob, charlie, profiles;
  const inbox = async (user, name) => (await request(user, '/v1/inbox')).filter(item => item.title === name);
  async function labAccounts() {
    const names = ['alice', 'bob', 'charlie'];
    const tokens = await Promise.all(names.map(n => login(n)));
    [alice, bob, charlie] = tokens;
    profiles = await Promise.all(tokens.map(token => request(token, '/v1/me')));
    assert.deepEqual(profiles.map(p => p.username), names);
  }
  await step('api-pkce', labAccounts);
  if (process.argv.includes('--permissions')) {
    await step('reset-lab-location', async () => {
      assert.equal(report.apk.android, '9');
      for (const kind of ['FINE', 'COARSE']) {
        ui.shell('pm', 'revoke', 'com.geotimecapsule.app', 'android.permission.ACCESS_' + kind + '_LOCATION');
      }
      ui.preflight();
      await ui.see('Đăng nhập');
    });
    await step('apk-bob-login', () => signIn('bob'));
    await step('apk-location-denied', async () => {
      await ui.tap('Quanh đây');
      await ui.tap('Tìm hộp gần tôi');
      await ui.tap(item => item['resource-id'] === 'com.android.packageinstaller:id/permission_deny_button');
      await ui.see('Hãy cho phép vị trí chính xác trong cài đặt để mở hộp.');
      ui.capture('denied');
      await ui.scrollTo('Xem Hộp thư');
      await ui.tap('Xem Hộp thư');
      await ui.see('Hộp đến');
      await ui.tap('Quanh đây');
    }, true);
    await step('apk-location-retry', async () => {
      await ui.move(center);
      await ui.tap('Tìm hộp gần tôi');
      await ui.tap(item => item['resource-id'] === 'com.android.packageinstaller:id/permission_allow_button');
      await ui.see('Cập nhật vị trí');
      await ui.tap('Trang chủ');
      await ui.scrollTo('@bob', true);
    }, true);
    await step('apk-bob-logout', signOut);
    return;
  }
  if (process.argv.includes('--geofence')) {
    await step('apk-bob-login', () => signIn('bob'));
    await exerciseAlerts({ ui, alice, bob, recipient: profiles[1].id, request, step, report });
    await step('apk-bob-logout', signOut);
    return;
  }
  await step('apk-alice-login', () => signIn('alice'));
  await step('maestro-restore-create-send', async () => {
    ui.grantLocation();
    await ui.move(center);
    ui.flow('create-private', title, note);
    const received = await inbox(bob, title);
    assert.equal(received.length, 1);
    assert.equal(received[0].status, 'not_due');
    assert.equal((await inbox(charlie, title)).length, 0);
    await request(charlie, '/v1/capsules/' + received[0].capsule_id + '/content', undefined, 404);
    ui.capture('sent');
    ui.key('BACK');
    await ui.scrollTo('@alice', true);
  }, true);
  const venue = 'Venue' + id;
  let qr;
  await step('maestro-qr-display-decode', async () => {
    ui.flow('display-venue', venue, note);
    qr = await ui.readQR();
    ui.key('BACK');
    await ui.scrollTo('@alice', true);
  });
  await step('apk-switch-bob', async () => {
    await signOut();
    await signIn('bob');
    await labAccounts();
  });
  await step('apk-bob-inbox', async () => {
    await ui.tap('Hộp thư');
    await ui.inboxRow(title);
    ui.key('BACK');
    await ui.scrollTo('@bob', true);
  }, true);
  await step('apk-claim-qr-code', async () => {
    await claim(qr, 'Hộp đã có trong Hộp đến của bạn.');
    assert.equal((await inbox(bob, venue)).length, 1);
    await ui.tap('Vào Hộp đến');
    await ui.inboxRow(venue);
    ui.key('BACK');
    await ui.scrollTo('@bob', true);
  });
  await step('invitation-claim-publish', async () => {
    await request(alice, '/v1/invitations', invitation, 201);
    await request(charlie, '/v1/invitations/claim', { code: invitation.code }, 404);
    await claim(invitation.code, 'Đã nhận lời mời');
    assert.ok(!ui.screen().some(item => item.label === 'Vào Hộp đến'));
    assert.equal((await inbox(bob, invitation.title)).length, 0);
    await request(alice, '/v1/invitations/' + invitation.id + '/publish', { recipient_id: profiles[1].id });
    await ui.tap('Về trang chủ');
    await ui.scrollTo('@bob', true);
    await ui.tap('Hộp thư');
    await ui.inboxRow(invitation.title, true);
  });
  const path = '/v1/capsules/' + invitation.id;
  await step('apk-gps-outside', async () => {
    await ui.move(far);
    await ui.tap('Xác nhận vị trí và mở');
    await ui.see(item => item.label.includes('ngoài vùng mở'));
    await request(bob, path + '/content', undefined, 403);
    ui.capture('outside');
  }, true);
  await step('apk-gps-unlock', async () => {
    await ui.move(center);
    await ui.tap('Xác nhận vị trí và mở');
    await ui.see(invitation.message);
    assert.equal((await request(bob, path + '/content')).message, invitation.message);
    await request(charlie, path + '/content', undefined, 404);
    assert.equal((await inbox(bob, invitation.title))[0]?.status, 'opened');
    ui.capture('opened');
    ui.key('BACK');
    await ui.see(invitation.title);
    ui.key('BACK');
    await ui.scrollTo('@bob', true);
  }, true);
  await step('apk-passport-revisit', async () => {
    let inPassport = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      const items = await request(bob, '/v1/passport');
      inPassport = items.some(item => item.capsule_id === invitation.id);
      if (inPassport) break;
      await delay(1000);
    }
    assert.ok(inPassport);
    await ui.tap('Hộ chiếu');
    await ui.tap(item => item.label.startsWith(invitation.title));
    await ui.see(invitation.message);
    ui.key('BACK');
    await ui.see(item => item.label.startsWith(invitation.title));
    ui.key('BACK');
    await ui.scrollTo('@bob', true);
  }, true);
  async function playJourney(kind, recipients, points) {
    const journey = {
      id: randomUUID(), title: kind + id, kind, recipient_ids: recipients,
      unlock_at: new Date(Date.now() - 86400000).toISOString(),
      stops: points.map((point, i) => ({ center: point, radius_m: 100, message: kind + i + id })),
    };
    await request(alice, '/v1/journeys', journey, 201);
    await ui.tap('Hộp thư');
    for (const [index, stop] of journey.stops.entries()) {
      const items = (await request(bob, '/v1/inbox')).filter(item => item.title.startsWith(journey.title));
      assert.equal(items.length, index + 1);
      const next = items.filter(item => item.status === 'due');
      assert.equal(next.length, 1);
      await ui.inboxRow(next[0].title, true);
      await ui.move(stop.center);
      await ui.tap('Xác nhận vị trí và mở');
      await ui.see(stop.message);
      await request(charlie, '/v1/capsules/' + next[0].capsule_id + '/content', undefined, 404);
      ui.key('BACK');
      await ui.see('Hộp thư');
    }
    const stats = (await request(alice, '/v1/journeys')).find(item => item.id === journey.id);
    assert.equal(stats.opened, 1);
    const other = (await request(charlie, '/v1/inbox')).filter(item => item.title.startsWith(journey.title));
    assert.deepEqual(other.map(item => item.status), kind === 'group' ? ['due'] : []);
    ui.key('BACK');
    await ui.scrollTo('@bob', true);
  }
  await step('apk-group', () => playJourney('group', [profiles[1].id, profiles[2].id], [center]), true);
  await step('apk-trail', () => playJourney('trail', [profiles[1].id], [far, center]), true);
  await step('apk-bob-logout', signOut);
  await step('api-group-trail-qr', async () => {
    await labAccounts();
    await smokeJourneys(request, alice, bob, charlie, profiles);
  });
}

await run().catch(() => { process.exitCode = 1; });
