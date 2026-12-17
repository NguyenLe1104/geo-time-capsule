import assert from 'node:assert/strict';
import test from 'node:test';
import { checkTarget, controls } from './android-e2e/device.mjs';

const emulator = { GEO_QA_DEVICE: 'disposable', ANDROID_SERIAL: 'emulator-5556' };

test('require disposable emulator and local lab accounts', () => {
  checkTarget(emulator);
  for (const options of [
    { ANDROID_SERIAL: 'real-device' }, { GEO_QA_DEVICE: '' }, { ANDROID_SERIAL: 'emulator-5556 & whoami' },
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
