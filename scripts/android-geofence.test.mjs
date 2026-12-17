import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

// Run the shipped task callback with fake OS boundaries. This cannot prove OS delivery.
function device(denied) {
  const values = new Map();
  const notifications = [];
  let callback;
  let regions = [];
  const permission = kind => async () => ({ granted: denied !== kind });
  const modules = {
    'react-native': { Platform: { OS: 'android' } },
    'react-native-mmkv': {
      createMMKV: () => ({
        set: (key, value) => values.set(key, value),
        getNumber: key => values.get(key),
        getBoolean: key => values.get(key),
      }),
    },
    'expo-location': {
      GeofencingEventType: { Enter: 1, Exit: 2 },
      requestForegroundPermissionsAsync: permission('foreground'),
      requestBackgroundPermissionsAsync: permission('background'),
      startGeofencingAsync: async (_, next) => { regions = next; },
      hasStartedGeofencingAsync: async () => regions.length > 0,
      stopGeofencingAsync: async () => { regions = []; },
    },
    'expo-notifications': {
      AndroidImportance: { DEFAULT: 3 },
      requestPermissionsAsync: permission('notifications'),
      setNotificationChannelAsync: async () => {},
      scheduleNotificationAsync: async notification => notifications.push(notification),
    },
    'expo-task-manager': {
      isTaskDefined: () => false,
      defineTask: (_, handler) => { callback = handler; },
    },
  };
  const source = readFileSync(new URL('../src/data/nearby-alerts.native.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const app = {};
  new Function('exports', 'require', outputText)(app, name => modules[name]);
  const enter = (identifier, eventType = 1, error) => callback({ data: { region: { identifier }, eventType }, error });
  return { ...app, enter, notifications, regions: () => regions };
}

const pin = { id: 'a', center: { latitude: 1, longitude: 2 }, radius_m: 50 };
for (const kind of ['foreground', 'background', 'notifications']) {
  test('geofence stays off after denial of ' + kind, async () => {
    const app = device(kind);
    await assert.rejects(app.setAlerts(true), /Hãy cấp quyền/);
    await app.monitor([pin]);
    assert.equal(app.alertsEnabled(), false);
    assert.deepEqual(app.regions(), []);
  });
}

test('monitor only pins, respect the radius floor and cap, clear obsolete regions', async () => {
  const app = device();
  await app.setAlerts(true);
  const radar = { id: 'radar', radius_m: 100 };
  await app.monitor([radar, pin, ...Array.from({ length: 21 }, (_, i) => ({ ...pin, id: String(i), radius_m: 200 }))]);
  assert.equal(app.regions().length, 20);
  assert.deepEqual(app.regions()[0], {
    identifier: 'a', ...pin.center, radius: 150, notifyOnEnter: true, notifyOnExit: false,
  });
  assert.equal(app.regions()[1].radius, 200);
  await app.monitor([radar]);
  assert.deepEqual(app.regions(), []);
});

test('enter only, generic alert per pin every 24h and none after disabling', async t => {
  const app = device();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await app.setAlerts(true);
  await app.monitor([pin]);
  await app.enter('a', 2);
  await app.enter('a', 1, new Error());
  await app.enter(undefined);
  assert.equal(app.notifications.length, 0);
  await app.enter('a');
  t.mock.timers.tick(86_399_999);
  await app.enter('a');
  assert.equal(app.notifications.length, 1);
  assert.deepEqual(app.notifications[0], {
    content: { title: 'Hộp thời gian', body: 'Bạn đang ở gần một hộp thời gian.' },
    trigger: { channelId: 'nearby-capsules' },
  });
  await app.enter('b');
  t.mock.timers.tick(1);
  await app.enter('a');
  assert.equal(app.notifications.length, 3);
  await app.setAlerts(false);
  await app.enter('c');
  assert.equal(app.notifications.length, 3);
  assert.deepEqual(app.regions(), []);
});

function locationAdapter(granted, canAskAgain = true) {
  const calls = [];
  const location = {
    Accuracy: { High: 4 },
    getForegroundPermissionsAsync: async () => ({ granted, canAskAgain }),
    requestForegroundPermissionsAsync: async () => { calls.push('request'); return { granted: true }; },
    hasServicesEnabledAsync: async () => true,
    getCurrentPositionAsync: async options => {
      calls.push(options.mayShowUserSettingsDialog);
      return { coords: pin.center, timestamp: Date.now() };
    },
  };
  const source = readFileSync(new URL('../src/data/location.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const app = {};
  new Function('exports', 'require', outputText)(app, () => location);
  return { ...app, calls };
}

test('return from permission UI cannot launch another permission or settings activity', async () => {
  const granted = locationAdapter(true);
  assert.deepEqual((await granted.refreshLocation()).point, pin.center);
  await granted.currentLocation();
  assert.deepEqual(granted.calls, [false, true]);
  const denied = locationAdapter(false);
  await assert.rejects(denied.refreshLocation(), denied.LocationPermissionError);
  assert.deepEqual(denied.calls, []);
  await denied.currentLocation();
  assert.deepEqual(denied.calls, ['request', true]);
  const blocked = locationAdapter(false, false);
  await assert.rejects(blocked.currentLocation(), blocked.LocationPermissionError);
  assert.deepEqual(blocked.calls, []);
});
