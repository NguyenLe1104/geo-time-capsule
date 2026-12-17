import assert from 'node:assert/strict';
import test from 'node:test';
import { countActivities } from './android-e2e/alerts.mjs';
import { checkFlags, checkReverse, checkTarget, controls } from './android-e2e/device.mjs';

const emulator = { GEO_QA_SHA256: 'a'.repeat(64), GEO_QA_DEVICE: 'disposable', ANDROID_SERIAL: 'emulator-5556' };

test('require disposable emulator and local lab accounts', () => {
  checkTarget(emulator);
  for (const options of [
    { GEO_QA_SHA256: '' }, { ANDROID_SERIAL: 'real-device' }, { GEO_QA_DEVICE: '' }, { ANDROID_SERIAL: 'emulator-5556 & whoami' },
    { CAPSULE_SMOKE_ISSUER: 'https://elsewhere' }, { CAPSULE_SMOKE_API: 'https://elsewhere' },
    { CAPSULE_SMOKE_PASSWORD: 'custom' }, { GEO_LD_CONSOLE: 'ldconsole', GEO_LD_INDEX: '0' },
  ]) assert.throws(() => checkTarget({ ...emulator, ...options }));
  checkTarget({ ...emulator, GEO_LD_CONSOLE: 'ldconsole', GEO_LD_INDEX: '1' });
});

test('prefer accessible labels and calculate tap centers from UI bounds', () => {
  const parsed = controls('<node text="old" content-desc="Hộp đến" bounds="[4,20][180,70]">' +
    '<node text="Xem hộp" bounds="[11,70][90,120]"/><node text="outside"/></node>');
  assert.deepEqual(parsed.map(({ label, x, y }) => [label, x, y]), [['Hộp đến', 92, 45], ['Xem hộp', 50, 95]]);
});

test('limit permission-loop evidence to the current observation window', () => {
  const activity = 'I am_resume_activity: [0,1,1,com.geotimecapsule.app/.MainActivity]';
  const prompt = 'I am_pause_activity: [0,2,com.android.packageinstaller/.permission.ui.GrantPermissionsActivity]';
  const lines = ['10.100 ' + prompt, '  20.110 ' + activity, '20.113 I am_resume_activity: [0,4,5,other/.Launcher]'];
  assert.deepEqual(countActivities(lines.join('\n'), 20), { resumes: 1, permissionScreens: 0 });
  lines.push('20.200 ' + prompt, '20.300 ' + activity, '20.450 ' + prompt, '20.500 ' + activity);
  assert.deepEqual(countActivities(lines.join('\n'), 20), { resumes: 3, permissionScreens: 2 });
});

test('all three reverse ports must map to the selected lab', () => {
  const mappings = 'usb tcp:18080 tcp:18080\nusb tcp:18081 tcp:18081\nusb tcp:19000 tcp:19000';
  checkReverse(mappings);
  assert.throws(() => checkReverse(mappings.replace('tcp:18081 tcp:18081', 'tcp:18081 tcp:5555')));
  assert.throws(() => checkReverse(mappings, '20000'));
});

test('a passing Android invocation cannot silently skip a requested suite', () => {
  for (const flags of [[], ['--permissions'], ['--geofence'], ['--geofence', '--sample-gps']]) checkFlags(flags);
  for (const flags of [['--permissions', '--geofence'], ['--sample-gps'], ['--geo']]) {
    assert.throws(() => checkFlags(flags));
  }
});
