import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';
import { z } from 'zod';

import * as notifications from '../src/domain/notifications.ts';

// Run the production module with isolated device adapters, without starting Metro.
function load(file, adapters, component) {
  const source = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: false,
    },
  });
  const result = {};
  const run = new Function('exports', 'require', outputText + (component ? '\nreturn ' + component : ''));
  const local = run(result, (name) => {
    assert.ok(Object.hasOwn(adapters, name), 'Missing adapter for ' + name);
    return adapters[name];
  });
  return local ?? result;
}

const alice = '00000000-0000-4000-8000-000000000001';
const bob = '00000000-0000-4000-8000-000000000002';
const token = 'ExpoPushToken[device]';
const enabled = { new_capsules: true, due_capsules: false };
const off = notifications.notificationsOff;

function device() {
  const preferences = new Map([[alice, JSON.stringify(enabled)], [bob, JSON.stringify(enabled)]]);
  const state = { stored: { owner: alice, token }, token, granted: true, prompts: 0, calls: [] };
  const push = load('data/push.native.ts', {
    zod: { z }, '@/domain/notifications': notifications,
    'expo-constants': { default: { expoConfig: { extra: { eas: { projectId: alice } } } } },
    'react-native': { Platform: { OS: 'android' } },
    'react-native-mmkv': { createMMKV: () => ({
      getString: (key) => preferences.get(key), set: (key, value) => preferences.set(key, value),
    }) },
    'expo-secure-store': {
      getItemAsync: async () => JSON.stringify(state.stored),
      setItemAsync: async (_, value) => { state.stored = JSON.parse(value); },
      deleteItemAsync: async () => { state.stored = undefined; },
    },
    'expo-notifications': {
      AndroidImportance: { DEFAULT: 3 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
      setNotificationHandler() {}, setNotificationChannelAsync: async () => {},
      getPermissionsAsync: async () => ({ granted: state.granted }),
      requestPermissionsAsync: async () => { state.prompts++; return { granted: state.granted }; },
      getExpoPushTokenAsync: async () => ({ data: state.token }),
    },
  });
  const api = { notificationDevice: async (body) => { state.calls.push(body); } };
  return { state, push, api };
}

test('overlapping restores after offline logout disable the stale registration only once', async () => {
  const { state, push, api } = device();
  const gate = Promise.withResolvers();
  const first = { notificationDevice: async (body) => {
    state.calls.push(body);
    if (!body.new_capsules) await gate.promise;
  } };
  const a = push.restoreNotificationDevice(first, bob);
  const b = push.restoreNotificationDevice(api, bob);
  await setImmediate();
  const during = state.calls.slice();
  gate.resolve();
  await Promise.all([a, b]);
  assert.deepEqual(during, [{ token, ...off }]);
  assert.equal(state.calls.filter((item) => !item.new_capsules).length, 1);
  assert.deepEqual(state.calls.at(-1), { token, ...enabled });
  assert.deepEqual(state.stored, { owner: bob, token });
});

test('same owner restores again without prompting and follows a rotated token', async () => {
  const { state, push, api } = device();
  await push.restoreNotificationDevice(api, alice);
  state.token = 'ExpoPushToken[next]';
  await push.restoreNotificationDevice(api, alice);
  assert.deepEqual(state.calls, [{ token, ...enabled }, { token, ...off }, { token: state.token, ...enabled }]);
  assert.equal(state.prompts, 0);
  assert.deepEqual(state.stored, { owner: alice, token: state.token });
});

test('a manual opt-in after switching account retires the old token even if it rotated', async () => {
  const { state, push, api } = device();
  state.token = 'ExpoPushToken[next]';
  await push.saveNotificationOptions(api, bob, enabled);
  assert.deepEqual(state.calls, [{ token, ...off }, { token: state.token, ...enabled }]);
});

test('logout aborts a hung request and late completion cannot delete the next session', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { push, state, api } = device();
  const late = Promise.withResolvers();
  let signal;
  const old = { notificationDevice: (_, value) => { signal = value; return late.promise; } };
  push.setNotificationViewer(alice);
  const release = push.releaseNotificationDevice(old);
  await setImmediate();
  t.mock.timers.tick(2500);
  assert.equal(signal?.aborted, true);
  await release;
  push.setNotificationViewer(bob);
  await push.restoreNotificationDevice(api, bob);
  late.resolve();
  await setImmediate();
  assert.deepEqual(state.stored, { owner: bob, token });
});

test('unregister checks both owner and token after the network call', async () => {
  for (const changed of [{ owner: bob, token }, { owner: alice, token: 'ExpoPushToken[next]' }]) {
    const { push, state } = device();
    push.setNotificationViewer(alice);
    await push.releaseNotificationDevice({ notificationDevice: async () => { state.stored = changed; } });
    assert.deepEqual(state.stored, changed);
  }
});

test('a logout that expires in the queue cannot start a late unregister on OAuth resume', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { push, state, api } = device();
  const gate = Promise.withResolvers();
  const old = { notificationDevice: async (body) => { state.calls.push(body); await gate.promise; } };
  push.setNotificationViewer(alice);
  const save = push.saveNotificationOptions(old, alice, enabled);
  await setImmediate();
  const release = push.releaseNotificationDevice(old);
  t.mock.timers.tick(2500);
  await release;
  const resume = push.restoreNotificationDevice(old, alice);
  gate.resolve();
  await Promise.all([save, resume]);
  assert.deepEqual(state.calls, [{ token, ...enabled }]);
  await push.restoreNotificationDevice(api, bob);
  assert.deepEqual(state.stored, { owner: bob, token });
});

test('notification client forwards cancellation and skips retries after cancellation', async (t) => {
  const session = { sessionRevision: () => 1, accessToken: async () => 'qa' };
  const { createAPI } = load('data/api.ts', {
    'expo/fetch': {}, 'expo-file-system': {}, zod: { z }, './session': session,
    '@/core/config/env': { env: { EXPO_PUBLIC_API_BASE_URL: 'https://example.invalid' } },
    '@/domain/capsule': {}, '@/domain/invitation': {}, '@/domain/meetup': {},
  });
  const controller = new AbortController();
  const send = t.mock.method(globalThis, 'fetch', async (_, init) => {
    assert.equal(init.signal, controller.signal);
    controller.abort();
    return new Response(null, { status: 401 });
  });
  const api = createAPI({});
  await assert.rejects(api.notificationDevice({ token, ...off }, controller.signal), /hủy/);
  assert.equal(send.mock.callCount(), 1);
});

test('failed work does not poison the queue, permission revocation disables both options', async () => {
  const { push, state, api } = device();
  state.granted = false;
  await assert.rejects(push.saveNotificationOptions(api, alice, enabled), push.NotificationPermissionError);
  assert.equal(await push.restoreNotificationDevice(api, alice), false);
  assert.deepEqual(push.notificationOptions(alice), off);
  assert.equal(state.stored, undefined);
  state.granted = true;
  assert.equal(await push.restoreNotificationDevice(api, alice), true);
  assert.deepEqual(push.notificationOptions(alice), off);
});

test('Polaroid native and fallback expose the same exports and action type', () => {
  const exported = (file) => {
    const source = ts.createSourceFile(file, readFileSync(new URL('../src/data/' + file, import.meta.url), 'utf8'), ts.ScriptTarget.Latest);
    return source.statements.filter((node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
      .map((node) => ts.isTypeAliasDeclaration(node) ? node.getText(source) : node.name.text).sort();
  };
  assert.deepEqual(exported('polaroid.native.ts'), exported('polaroid.ts'));
});

// Capture the mutation callbacks configured by each component. No native UI is rendered.
function screen(file, name, extra = {}, initialError = new Error('old')) {
  const mutations = [];
  const effects = [];
  const state = [];
  let index = 0;
  const auth = { useCapsuleSession: () => ({ api: {} }) };
  const ui = { Action: 'Action', Group: 'Group', Copy: 'Copy', Page: 'Page', Problem: 'Problem' };
  const component = load('presentation/' + file + '.tsx', {
    react: {
      useCallback: (fn) => fn, useRef: (current) => ({ current }),
      useState(initial) {
        const key = index++;
        if (!(key in state)) state[key] = typeof initial === 'function' ? initial() : initial;
        return [state[key], (value) => { state[key] = value; }];
      },
    },
    'react/jsx-runtime': jsx,
    '@tanstack/react-query': {
      useQueryClient: () => ({}), useQuery: () => ({}),
      useMutation(options) {
        const mutation = { ...options, isError: true, error: initialError, reset: () => {
          mutation.error = null;
          mutation.isError = false;
        } };
        mutations.push(mutation);
        return mutation;
      },
    },
    'expo-router': { useFocusEffect: (effect) => effects.push(effect) },
    'react-native': { StyleSheet: { create: (styles) => styles } },
    './auth': auth, '@/presentation/auth': auth, './ui': ui, '@/presentation/ui': ui,
    '@/data/api': { APIError: Error }, '@/data/location': { LocationPermissionError: Error },
    'expo-audio': {}, 'expo-image': {}, 'expo-location': {}, 'react-native-reanimated': {},
    '@/domain/local-draft': {}, '@/data/draft-media': {}, '@/data/polaroid': { PhotoLibraryPermissionError: Error },
    ...extra,
  }, name);
  return { mutations, effects, state, render(props) {
    index = 0;
    mutations.length = 0;
    return component(props);
  } };
}

test('focused settings resync after permission changes and unsubscribe on blur', async () => {
  const { push, state, api } = device();
  let resume;
  const settings = screen('notification-settings', 'NotificationSettings', {
    '@/data/push': push,
    './auth': { useCapsuleSession: () => ({ api }) },
    'react-native': { AppState: { addEventListener(event, fn) {
      assert.equal(event, 'change');
      resume = fn;
      return { remove: () => { resume = undefined; } };
    } } },
  }, new push.NotificationPermissionError());
  settings.render({ owner: alice });
  const change = settings.mutations[0];
  state.granted = false;
  const blur = settings.effects[0]();
  await setImmediate();
  assert.deepEqual(settings.state[0], off);
  assert.ok(change.error);
  state.granted = true;
  resume('active');
  await setImmediate();
  assert.equal(change.error, null);
  blur();
  assert.equal(resume, undefined);
});

test('audio resumes a fresh source but replaces it after 45 seconds or completion', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const replacements = [];
  const status = { playing: false, didJustFinish: false };
  const audio = screen('capsule-detail', 'AudioLink', {
    'expo-audio': {
      useAudioPlayer: () => ({ play() {}, pause() {}, replace: (source) => replacements.push(source) }),
      useAudioPlayerStatus: () => status, setAudioModeAsync: async () => {},
    },
  });
  let urls = 0;
  const play = () => {
    audio.render({ refresh: async () => ++urls });
    return audio.mutations[0].mutationFn();
  };
  await play();
  status.playing = true;
  await play();
  status.playing = false;
  t.mock.timers.tick(44_999);
  await play();
  assert.deepEqual(replacements, [1]);
  t.mock.timers.tick(1);
  await play();
  status.didJustFinish = true;
  await play();
  assert.deepEqual(replacements, [1, 2, 3]);
});

test('manual content reload resets AudioLink while a play request leaves its key intact', async () => {
  let version = 100;
  const content = { title: 'test', audio_url: 'test-source' };
  const view = screen('capsule-detail', 'CapsuleDetail', {
    '@/presentation/auth': { useCapsuleSession: () => ({ api: { content: async () => content } }) },
    '@tanstack/react-query': {
      useMutation: () => ({}), useQueryClient: () => ({}),
      useQuery: ({ queryKey }) => queryKey[0] === 'opening' ? { data: { status: 'opened' } } : {
        data: content, dataUpdatedAt: version, refetch: async () => { version++; return { data: content }; },
      },
    },
  });
  const actions = () => view.render({ id: alice }).props.children[0].props.children.filter(Boolean);
  const player = () => actions().find((item) => item.props.refresh);
  const before = player().key;
  assert.equal(await player().props.refresh(), content.audio_url);
  assert.equal(player().key, before);
  actions().find((item) => item.props.label === 'Tải lại tệp').props.onPress();
  assert.notEqual(player().key, before);
});

for (const [file, component, count] of [['meetup', 'SealNote', 2], ['polaroid', 'PolaroidEditor', 3],
  ['capsule-detail', 'CapsuleDetail', 2]]) {
  test(component + ' clears stale errors on every sibling action', async () => {
    for (let i = 0; i < count; i++) {
      const view = screen(file, component);
      view.render({ id: alice, content: {} });
      assert.equal(view.mutations.length, count);
      await view.mutations[i].onMutate?.();
      for (const [j, mutation] of view.mutations.entries()) {
        if (j !== i) assert.ok(!mutation.error, 'old error left by mutation ' + j);
      }
    }
  });
}
