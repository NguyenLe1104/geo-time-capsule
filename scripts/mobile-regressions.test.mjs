import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { QueryClient } from '@tanstack/react-query';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';
import { z } from 'zod';

import * as notifications from '../src/domain/notifications.ts';
import * as pagination from '../src/domain/pagination.ts';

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
      remove: (key) => preferences.delete(key),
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

function sessionFlags() {
  const flags = new Map();
  return { createMMKV: () => ({
    getBoolean: key => flags.get(key),
    set(key, value) {
      assert.equal(typeof value, 'boolean');
      flags.set(key, value);
    },
    remove: key => flags.delete(key),
  }) };
}

test('failed refresh deletion and overwrite cannot restore the old account after restart', async () => {
  const secure = new Map();
  const flags = sessionFlags();
  let broken = false;
  const refreshes = [];
  const restart = () => load('data/session.ts', {
    'react-native-mmkv': flags,
    './anniversaries': { clearAnniversaries: async () => {} },
    '@/core/config/env': { env: {} },
    'expo-auth-session': { refreshAsync: async ({ refreshToken }) => {
      refreshes.push(refreshToken);
      return { accessToken: 'current' };
    } },
    'expo-secure-store': {
      getItemAsync: async key => secure.get(key),
      setItemAsync: async (key, value) => {
        if (broken) throw new Error('storage unavailable');
        secure.set(key, value);
      },
      deleteItemAsync: async key => {
        if (broken) throw new Error('storage unavailable');
        secure.delete(key);
      },
    },
  });
  const first = restart();
  await first.acceptSession({ refreshToken: 'alice' });
  await first.bindDeletionReceipt('receipt', first.sessionRevision());
  broken = true;
  await assert.rejects(first.clearSession(), /storage unavailable/);
  broken = false;
  const app = restart();
  assert.equal(await app.accessToken({}), null);
  assert.equal(await app.isSessionReceipt('receipt'), false);
  assert.deepEqual(refreshes, []);
  await app.acceptSession({ refreshToken: 'bob' });
  assert.equal(await restart().accessToken({}), 'current');
  assert.deepEqual(refreshes, ['bob']);
});

for (const failedKey of ['capsules-oidc-deletion', 'capsules-oidc-refresh']) {
  test('logout survives a SecureStore deletion failure on ' + failedKey, async () => {
    const values = new Map();
    const flags = sessionFlags();
    let failing = false;
    const restart = () => load('data/session.ts', {
      'react-native-mmkv': flags,
      './anniversaries': { clearAnniversaries: async () => {} },
      '@/core/config/env': { env: {} },
      'expo-auth-session': { refreshAsync: async () => ({ accessToken: 'unexpected' }) },
      'expo-secure-store': {
        getItemAsync: async key => values.get(key),
        setItemAsync: async (key, value) => values.set(key, value),
        deleteItemAsync: async key => {
          if (failing && key === failedKey) throw new Error('storage unavailable');
          values.delete(key);
        },
      },
    });
    const session = restart();
    await session.acceptSession({ refreshToken: 'alice' });
    await session.bindDeletionReceipt('receipt', session.sessionRevision());
    failing = true;
    await assert.rejects(session.clearSession(), /storage unavailable/);
    failing = false;
    assert.equal(await restart().accessToken({}), null);
    if (failedKey.endsWith('refresh')) assert.equal(await restart().isSessionReceipt('receipt'), false);
  });
}

test('a stalled token on cold start releases the profile query for retry and cannot send late', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const firstToken = Promise.withResolvers();
  let attempts = 0;
  const session = { sessionRevision: () => 1, accessToken: async () => ++attempts === 1 ? firstToken.promise : 'retry' };
  const { createAPI } = load('data/api.ts', {
    'expo/fetch': {}, 'expo-file-system': {}, zod: { z }, './session': session,
    '@/core/config/env': { env: { EXPO_PUBLIC_API_BASE_URL: 'https://example.invalid' } },
    '@/domain/capsule': capsule, '@/domain/community': {}, '@/domain/pagination': pagination,
    '@/domain/invitation': {}, '@/domain/meetup': {}, '@/domain/safety': {}, '@/domain/journey': {},
  });
  const account = { id: alice, username: 'alice' };
  const send = t.mock.method(globalThis, 'fetch', async () => Response.json(account));
  const api = createAPI({});
  const client = new QueryClient();
  t.after(() => client.clear());
  const queryKey = ['profile'];
  const options = { queryKey, queryFn: api.me, retry: false };
  assert.equal(client.getQueryData(queryKey), undefined);
  const first = client.fetchQuery(options).catch(error => error);
  await setImmediate();
  t.mock.timers.tick(29_999);
  await setImmediate();
  assert.equal(client.getQueryState(queryKey).fetchStatus, 'fetching');
  t.mock.timers.tick(1);
  await setImmediate();
  const failed = client.getQueryState(queryKey);
  assert.equal(failed.fetchStatus, 'idle');
  assert.equal(failed.status, 'error');
  assert.equal(failed.data, undefined);
  assert.equal((await first).message, 'Quá thời gian tải tài khoản. Hãy thử lại.');
  assert.equal(send.mock.callCount(), 0);
  assert.deepEqual(await client.fetchQuery(options), account);
  assert.equal(send.mock.callCount(), 1);
  firstToken.resolve('stale');
  await setImmediate();
  assert.equal(send.mock.callCount(), 1);
  assert.deepEqual(client.getQueryData(queryKey), account);
});

for (const status of [200, 403, 401]) {
  test('session change during HTTP ' + status + ' rejects the old result without retry', async t => {
    let revision = 0;
    const session = { sessionRevision: () => revision, accessToken: async () => 'qa' };
    const { createAPI } = load('data/api.ts', {
      'expo/fetch': {}, 'expo-file-system': {}, zod: { z }, './session': session,
      '@/core/config/env': { env: { EXPO_PUBLIC_API_BASE_URL: 'https://example.invalid' } },
      '@/domain/capsule': { userSchema: z.object({ username: z.string() }) },
      '@/domain/community': {},
      '@/domain/pagination': pagination,
      '@/domain/invitation': {}, '@/domain/meetup': {}, '@/domain/safety': {}, '@/domain/journey': {},
    });
    const send = t.mock.method(globalThis, 'fetch', async () => {
      if (status === 401) revision++;
      return {
        status, ok: status === 200,
        json: async () => {
          revision++;
          return { username: 'alice', error: 'not_found' };
        },
      };
    });
    await assert.rejects(createAPI({}).me(), { code: 'unauthorized' });
    assert.equal(send.mock.callCount(), 1);
  });
}

test('a completed upload cannot signal success after logout', async t => {
  let revision = 0;
  const { createAPI } = load('data/api.ts', {
    'expo/fetch': { fetch: async () => { revision++; return { ok: true }; } },
    'expo-file-system': { File: class extends Blob { constructor() { super(['image']); } } },
    zod: { z }, './session': { sessionRevision: () => revision, accessToken: async () => 'qa' },
    '@/core/config/env': { env: { EXPO_PUBLIC_API_BASE_URL: 'https://example.invalid' } },
    '@/domain/capsule': { uploadSchema: z.object({ url: z.url(), fields: z.object({}) }) },
    '@/domain/community': {},
    '@/domain/pagination': pagination,
    '@/domain/invitation': {}, '@/domain/meetup': {}, '@/domain/safety': {}, '@/domain/journey': {},
  });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ url: 'https://example.invalid', fields: {} }));
  await assert.rejects(createAPI({}).upload('draft', 'photo', 'file:///photo'), { code: 'unauthorized' });
  assert.equal(revision, 1);
});

test('notification client forwards cancellation and skips retries after cancellation', async (t) => {
  const session = { sessionRevision: () => 1, accessToken: async () => 'qa' };
  const { createAPI } = load('data/api.ts', {
    'expo/fetch': {}, 'expo-file-system': {}, zod: { z }, './session': session,
    '@/core/config/env': { env: { EXPO_PUBLIC_API_BASE_URL: 'https://example.invalid' } },
    '@/domain/capsule': {}, '@/domain/invitation': {}, '@/domain/meetup': {}, '@/domain/safety': {},
    '@/domain/community': {},
    '@/domain/pagination': pagination,
    '@/domain/journey': {},
  });
  const controller = new AbortController();
  const send = t.mock.method(globalThis, 'fetch', async (_, init) => {
    assert.equal(init.signal.aborted, false);
    controller.abort();
    assert.equal(init.signal.aborted, true);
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
  const ui = { Action: 'Action', Group: 'Group', Copy: 'Copy', Page: 'Page', Problem: 'Problem', palette: {}, font: {} };
  const component = load('presentation/' + file + '.tsx', {
    react: {
      useCallback: (fn) => fn, useRef: (current) => ({ current }),
      useState(initial) {
        const key = index++;
        if (!(key in state)) state[key] = typeof initial === 'function' ? initial() : initial;
        return [state[key], (value) => { state[key] = typeof value === 'function' ? value(state[key]) : value; }];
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
    '@/presentation/journal': {}, './journal': {}, '@/presentation/memory-header': {},
    './auth': auth, '@/presentation/auth': auth, './ui': ui, '@/presentation/ui': ui, '@/presentation/capsule-safety': {},
    '@/presentation/feedback': {}, './community-cache': load('presentation/community-cache.tsx', {}),
    './audio-link': {}, './anniversary': {}, './meetup-recording': {}, '@/presentation/audio-link': {}, '@/presentation/anniversary': {},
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
  const audio = screen('audio-link', 'AudioLink', {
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

for (const [file, component, count] of [['meetup', 'SealNote', 2], ['polaroid', 'PolaroidEditor', 3], ['capsule-safety', 'CapsuleSafety', 2],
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

test('deleting an account only clears its own push settings and registration', async () => {
  for (const owner of [alice, bob]) {
    const { push, state, api } = device();
    await push.forgetDeletedDevice(api, owner);
    await push.releaseNotificationDevice(api);
    assert.deepEqual(state.calls, []);
    assert.deepEqual(push.notificationOptions(owner), off);
    assert.deepEqual(push.notificationOptions(owner === alice ? bob : alice), enabled);
    assert.deepEqual(state.stored, owner === alice ? undefined : { owner: alice, token });
  }
});

test('local deletion removes corrupt drafts and photo/audio directory for one validated owner', () => {
  const keys = new Set([alice + '.corrupt', alice + '.' + bob, bob + '.' + alice]);
  const removed = [];
  const { removeAccountDrafts } = load('data/drafts.ts', {
    zod: { z }, 'expo-crypto': {}, '@/domain/local-draft': {}, './invitations': {}, './api': {},
    'react-native-mmkv': { createMMKV: () => ({ getAllKeys: () => [...keys], remove: (key) => keys.delete(key) }) },
    'expo-file-system': {
      Paths: { document: 'private' },
      Directory: class {
        constructor(...segments) { this.segments = segments; this.exists = true; }
        delete() { removed.push(this.segments); }
      },
    },
  });
  assert.throws(() => removeAccountDrafts('../'));
  assert.equal(keys.size, 3);
  removeAccountDrafts(alice);
  assert.deepEqual([...keys], [bob + '.' + alice]);
  assert.deepEqual(removed, [['private', 'capsule-drafts', alice]]);
});

test('delayed push registration cannot repopulate deleted preferences', async () => {
  const { state, push } = device();
  const sent = Promise.withResolvers();
  const returnResponse = Promise.withResolvers();
  const api = { notificationDevice: async () => { sent.resolve(); await returnResponse.promise; } };
  const restoring = push.restoreNotificationDevice(api, alice);
  await sent.promise;
  const clearing = push.forgetDeletedDevice(api, alice);
  assert.deepEqual(push.notificationOptions(alice), off);
  returnResponse.resolve();
  await Promise.all([restoring, clearing]);
  assert.deepEqual(push.notificationOptions(alice), off);
  assert.equal(state.stored, undefined);
  assert.deepEqual(push.notificationOptions(bob), enabled);
});

function deletionDevice() {
  const flags = sessionFlags();
  const receipt = '00000000-0000-4000-8000-000000000003';
  const sent = '00000000-0000-4000-8000-000000000004';
  const pending = '00000000-0000-4000-8000-000000000005';
  const index = new Map();
  const secure = new Map();
  const state = { confirmed: false, offline: false, failFiles: false, lost: false, posts: 0, checks: 0, cleaned: [] };
  const secureStore = {
    getItemAsync: async (key) => secure.get(key),
    setItemAsync: async (key, value) => secure.set(key, value),
    deleteItemAsync: async (key) => secure.delete(key),
  };
  function restart() {
    const session = load('data/session.ts', {
      'react-native-mmkv': flags,
      './anniversaries': { clearAnniversaries: async () => {} },
      'expo-secure-store': secureStore, '@/core/config/env': { env: {} },
      'expo-auth-session': { refreshAsync: async () => ({ accessToken: 'qa', refreshToken: 'rotated' }) },
    });
    const deletion = load('data/account-deletion.ts', {
      './auth-onboarding': { forgetFirstSteps() {} },
      './venue-codes': { forgetVenues: async () => {} },
      zod: { z }, './session': session, 'expo-secure-store': secureStore,
      'expo-crypto': { randomUUID: () => receipt },
      'react-native-mmkv': { createMMKV: () => ({
        getAllKeys: () => [...index.keys()], getString: (key) => index.get(key),
        set: (key, value) => index.set(key, value), remove: (key) => index.delete(key),
      }) },
      './api': { deletionConfirmed: async (value) => {
        assert.equal(value, receipt);
        state.checks++;
        if (state.offline) throw new Error('offline');
        return state.confirmed;
      } },
      './invitations': {
        pendingInvite: async () => pending,
        clearPendingInvite: async (id) => state.cleaned.push(id),
        clearSentInvite: async (id) => state.cleaned.push(id),
      },
      './drafts': { removeAccountDrafts(owner) {
        state.cleaned.push('drafts-' + owner);
        if (state.failFiles) throw new Error('filesystem failure');
      } },
      './push': { forgetDeletedDevice: async (api, owner) => {
        state.cleaned.push((api ? 'current-' : 'old-') + owner);
      } },
    });
    return { ...deletion, session };
  }
  const api = {
    invitations: async () => {
      if (state.posts && state.confirmed) throw new Error('account_deleted');
      return [{ capsule_id: sent }];
    },
    requestDeletion: async (confirmation, value) => {
      state.posts++;
      assert.equal(confirmation, 'DELETE');
      assert.equal(value, receipt);
      assert.deepEqual(state.cleaned, []);
      assert.equal(index.get(alice), JSON.stringify([sent]));
      assert.ok([...secure.values()].some((item) => item.includes(receipt)));
      if (state.lost) throw new Error('lost');
      return { status: 'pending' };
    },
  };
  return { api, state, restart, pending, sent, index };
}

test('cleanup needs a confirmed deletion and retries failed local cleanup', async () => {
  for (const outcome of ['ok', 'denied', 'lost', 'cleanup-error']) {
    const { api, state, restart, pending, sent, index } = deletionDevice();
    const { requestAccountDeletion, resumeAccountDeletions } = restart();
    state.lost = outcome === 'lost' || outcome === 'denied';
    state.confirmed = outcome !== 'denied';
    state.failFiles = outcome === 'cleanup-error';
    if (outcome === 'denied') {
      await assert.rejects(requestAccountDeletion(api, alice), /chưa xác nhận/);
      assert.deepEqual(state.cleaned, []);
      continue;
    }
    assert.deepEqual(await requestAccountDeletion(api, alice), { cleared: !state.failFiles });
    assert.deepEqual(state.cleaned.sort(), ['drafts-' + alice, pending, 'current-' + alice, sent].sort());
    if (state.failFiles) {
      assert.equal(index.size, 1);
      state.failFiles = false;
      assert.deepEqual(await resumeAccountDeletions(api), { cleared: true });
    }
    assert.equal(index.size, 0);
  }
});

test('both responses lost, restart and refresh recover without replaying deletion or signing out a new user', async () => {
  for (const switched of [false, true]) {
    const { api, state, restart, pending, sent, index } = deletionDevice();
    const app = restart();
    await app.session.acceptSession({ refreshToken: 'alice' });
    state.lost = state.offline = true;
    await assert.rejects(app.requestAccountDeletion(api, alice), /kết nối/);
    assert.deepEqual(state.cleaned, []);
    const resumed = restart();
    if (switched) await resumed.session.acceptSession({ refreshToken: 'bob' });
    await resumed.session.accessToken({}, true);
    assert.equal(await resumed.resumeAccountDeletions(api), undefined);
    state.offline = false;
    assert.deepEqual(await resumed.resumeAccountDeletions(api), switched ? undefined : { unconfirmed: true });
    assert.deepEqual(state.cleaned, []);
    state.confirmed = true;
    const result = await resumed.resumeAccountDeletions(api);
    assert.deepEqual(result, switched ? undefined : { cleared: true });
    const expected = switched ? ['old-' + alice] : ['current-' + alice, pending];
    assert.deepEqual(state.cleaned.sort(), [...expected, 'drafts-' + alice, sent].sort());
    assert.equal(index.size, 0);
    assert.equal(await resumed.resumeAccountDeletions(api), undefined);
    assert.equal(state.posts, 1);
  }
});

test('manual retry checks the saved receipt before a now forbidden invitations request', async () => {
  const { api, state, restart } = deletionDevice();
  const app = restart();
  state.lost = state.offline = true;
  await assert.rejects(app.requestAccountDeletion(api, alice), /kết nối/);
  state.offline = false;
  state.confirmed = true;
  assert.deepEqual(await restart().requestAccountDeletion(api, alice), { cleared: true });
  assert.equal(state.posts, 1);
});

test('uncommitted deletion warns only its owner, bounds receipt checks and requires a manual retry', async () => {
  const { api, state, restart, index } = deletionDevice();
  const first = restart();
  await first.session.acceptSession({ refreshToken: 'alice' });
  state.lost = state.offline = true;
  await assert.rejects(first.requestAccountDeletion(api, alice), /Chưa rõ máy chủ đã nhận/);
  state.offline = false;
  const app = restart();
  assert.deepEqual(await app.resumeAccountDeletions(api, true), { unconfirmed: true });
  for (let i = 0; i < 10; i++) assert.equal(await app.resumeAccountDeletions(api), undefined);
  assert.equal(state.checks, 4); // initial response check plus three bounded checks
  assert.equal(state.posts, 1);
  assert.deepEqual(state.cleaned, []);
  assert.equal(index.size, 1);
  state.lost = false;
  assert.deepEqual(await app.requestAccountDeletion(api, alice), { cleared: true });
  assert.equal(state.posts, 2);
  assert.equal(index.size, 0);
});

test('checking resumes on foreground even after all three polling attempts were offline', async () => {
  const { api, state, restart } = deletionDevice();
  const app = restart();
  state.lost = state.offline = true;
  await assert.rejects(app.requestAccountDeletion(api, alice), /kết nối/);
  await app.resumeAccountDeletions(api);
  await app.resumeAccountDeletions(api);
  assert.deepEqual(await app.resumeAccountDeletions(api), { unconfirmed: true });
  await app.resumeAccountDeletions(api);
  assert.equal(state.checks, 4);
  assert.deepEqual(state.cleaned, []);
  state.offline = false;
  state.confirmed = true;
  assert.deepEqual(await app.resumeAccountDeletions(api, true), { cleared: true });
  assert.equal(state.posts, 1);
});

test('a receipt confirmed before OIDC discovery completes still signs out the bound session', async () => {
  const { api, state, restart, pending } = deletionDevice();
  const first = restart();
  await first.session.acceptSession({ refreshToken: 'alice' });
  state.lost = state.offline = true;
  await assert.rejects(first.requestAccountDeletion(api, alice), /kết nối/);
  const restored = restart();
  state.offline = false;
  state.confirmed = true;
  assert.deepEqual(await restored.resumeAccountDeletions(undefined), { cleared: true });
  await restored.session.clearSession();
  assert.equal(await restored.session.accessToken({}), null);
  assert.ok(state.cleaned.includes(pending));
  assert.equal(state.posts, 1);
});

test('blocking needs confirmation and clears cached boxes on success, preserving the profile', async () => {
  const calls = [];
  let actions;
  const api = { blockSender: async (id) => calls.push(id), reportCapsule: async (...args) => calls.push(args) };
  const view = screen('capsule-safety', 'CapsuleSafety', {
    './auth': { useCapsuleSession: () => ({ api }) },
    'expo-router': { router: { dismissTo: (path) => calls.push(path) } },
    'react-native': { Alert: { alert: (_, __, options) => { actions = options; } } },
    '@tanstack/react-query': {
      useQueryClient: () => ({ resetQueries({ predicate }) {
        for (const key of ['content', 'opening', 'inbox', 'nearby', 'passport', 'meetups', 'sent', 'friends', 'feedback', 'blocks', 'profile']) {
          assert.equal(predicate({ queryKey: [key] }), key !== 'profile');
        }
        calls.push('reset');
      } }),
      useQuery: () => ({ data: { username: 'alice' } }),
      useMutation: (options) => ({ mutate: async (value) => {
        await options.mutationFn(value);
        options.onSuccess?.();
      } }),
    },
  });
  assert.equal(view.render({ id: bob, sender: 'alice' }), null);
  const buttons = view.render({ id: bob, sender: 'bob' }).props.children;
  buttons[0].props.onPress();
  const options = view.render({ id: bob, sender: 'bob' }).props.children[0].props.children[1];
  await options[1].props.onPress();
  assert.deepEqual(calls, [[bob, 'abuse']]);
  buttons[1].props.onPress();
  assert.equal(actions[0].style, 'cancel');
  assert.equal(calls.length, 1);
  await actions[1].onPress();
  assert.deepEqual(calls, [[bob, 'abuse'], bob, 'reset', '/']);
});

test('an OAuth callback leaves the invitation intact for the next authenticated layout', async () => {
  const capsule = load('domain/capsule.ts', { zod: { z } });
  const invitation = load('domain/invitation.ts', { zod: { z }, './capsule': capsule });
  const stored = new Map();
  const data = load('data/invitations.ts', {
    '@/domain/invitation': invitation, '@/core/config/env': {}, 'react-native': {}, 'expo-crypto': {},
    'expo-secure-store': {
      getItemAsync: async (key) => stored.get(key),
      setItemAsync: async (key, value) => stored.set(key, value),
      deleteItemAsync: async (key) => stored.delete(key),
    },
  });
  const { redirectSystemPath } = load('app/+native-intent.tsx', {
    '@/data/invitations': data, '@/domain/invitation': invitation,
  });
  const pushed = [];
  const restore = load('app/_layout.tsx', {
    'expo-font': {},
    '@/global.css': {}, '@/data/nearby-alerts': {}, '@/data/invitations': data,
    '@/presentation/auth': {}, '@/presentation/ui': {}, '@/presentation/notification-routes': {},
    '@/presentation/outbox': {}, 'expo-status-bar': {},
    '@tanstack/react-query': {}, 'react-native-safe-area-context': {}, 'react/jsx-runtime': jsx,
    react: { useEffect: (effect) => effect(), useRef: (current) => ({ current }) },
    'expo-router': {
      useRootNavigationState: () => ({ key: 'ready' }), usePathname: () => '/',
      router: { push: (route) => pushed.push(route) },
    },
  }, 'OpenPendingInvite');
  const banner = [];
  const unsubscribe = data.watchPendingInvite(visible => banner.push(visible));
  await setImmediate();
  assert.deepEqual(banner, [false]);
  await redirectSystemPath({ path: invitation.invitationLink(alice), initial: false });
  await setImmediate();
  assert.deepEqual(banner, [false, true]);
  assert.equal(await redirectSystemPath({ path: 'com.geotimecapsule.app://oauthredirect', initial: false }), '/');
  restore();
  await setImmediate();
  assert.deepEqual(pushed, [{ pathname: '/invite', params: { code: alice } }]);
  await data.clearPendingInvite(alice);
  restore();
  await setImmediate();
  assert.equal(pushed.length, 1);
  assert.deepEqual(banner, [false, true, false]);
  unsubscribe();
  await redirectSystemPath({ path: invitation.invitationLink(alice), initial: true });
  await setImmediate();
  assert.deepEqual(banner, [false, true, false]);
});

const capsule = load('domain/capsule.ts', { zod: { z } });
const invitation = load('domain/invitation.ts', { zod: { z }, './capsule': capsule });
const localDraft = load('domain/local-draft.ts', { zod: { z }, './capsule': capsule, './invitation': invitation });
const journey = load('domain/journey.ts', { zod: { z }, './capsule': capsule });
const journeyID = '00000000-0000-4000-8000-000000000003';
const venueCode = '00000000-0000-4000-8000-000000000004';

function propsOf(node) {
  if (Array.isArray(node)) return node.flatMap(propsOf);
  return node?.props ? [node.props, ...propsOf(node.props.children)] : [];
}

function journeyEditor(kind, code = venueCode) {
  const ids = [journeyID, code];
  const calls = [];
  const api = {
    me: async () => ({ id: alice, username: 'alice' }),
    recipient: async (username) => {
      assert.equal(username, 'bob');
      return { id: bob, username };
    },
    createJourney: async (request) => {
      const retry = calls.some((entry) => entry.id === request.id);
      calls.push(request);
      if (!retry) throw new Error('response lost');
      return { id: request.id };
    },
  };
  const view = screen('new-journey', 'NewJourney', {
    '@expo/ui/community/datetime-picker': {}, 'expo-crypto': { randomUUID: () => ids.shift() },
    '@/domain/journey': journey, '@/domain/local-draft': localDraft, '@/domain/invitation': invitation,
    './journal': {}, './journey-card': { journeyNames: {} }, './auth': { useCapsuleSession: () => ({ api }) },
    '@/data/venue-codes': { rememberVenue: async (owner, id, value) => calls.push({ owner, journey: id, value }) },
  });
  function fill(name, value, index = 0) {
    const inputs = propsOf(view.render({ kind })).filter((props) => props.accessibilityLabel === name);
    inputs[index].onChangeText(value);
  }
  function stop(i) {
    fill('Lời nhắn chặng ' + (i + 1), 'qa');
    fill('Vĩ độ', String(i + 1), i);
    fill('Kinh độ', '1', i);
  }
  fill('Tên hành trình', 'qa');
  stop(0);
  return { calls, fill, stop, render: () => view.render({ kind }), prepare: () => {
    view.render({ kind });
    return view.mutations[1].mutationFn();
  }, submit: (review) => view.mutations[2].mutationFn(review) };
}

test('venue stores a distinct private QR before sending, and retries the exact same request', async () => {
  const form = journeyEditor('venue');
  const review = await form.prepare();
  assert.deepEqual(review.request.recipient_ids, []);
  assert.equal(review.request.code, venueCode);
  assert.equal(review.request.id, journeyID);
  await assert.rejects(form.submit(review), /lost/);
  await form.submit(review);
  const saved = { owner: alice, journey: journeyID, value: venueCode };
  assert.deepEqual(form.calls, [saved, review.request, saved, review.request]);
  await assert.rejects(journeyEditor('venue', journeyID).prepare(), /mã riêng/);
});

test('group validates account handles, count and aliases before resolving distinct recipients', async () => {
  const form = journeyEditor('group');
  for (const input of ['alice', 'alice, @ALICE', 'missing!, bob', Array(13).fill('bob').join(',')]) {
    form.fill('Tài khoản người nhận', input);
    await assert.rejects(form.prepare());
  }
  form.fill('Tài khoản người nhận', '@alice, BOB');
  const review = await form.prepare();
  assert.deepEqual(review.names, ['@alice', '@bob']);
  assert.deepEqual(review.request.recipient_ids, [alice, bob]);
  assert.equal(review.request.code, undefined);
  assert.equal(form.calls.length, 0);
});

test('private trail supports a third stop, rejects missing details, invalid coordinates and radius', async () => {
  const form = journeyEditor('trail');
  form.fill('Tài khoản người nhận', 'alice');
  await assert.rejects(form.prepare(), /Chặng 2/);
  form.stop(1);
  assert.equal((await form.prepare()).request.stops.length, 2);
  propsOf(form.render()).find(({ label }) => label === 'Thêm chặng thứ ba').onPress();
  form.stop(2);
  form.fill('Kinh độ', '181', 2);
  await assert.rejects(form.prepare(), /Chặng 3/);
  form.fill('Kinh độ', '-180', 2);
  form.fill('Bán kính mở', '501', 2);
  await assert.rejects(form.prepare(), /bán kính/);
  form.fill('Bán kính mở', '500', 2);
  const review = await form.prepare();
  assert.equal(review.request.stops.length, 3);
  assert.deepEqual(review.request.recipient_ids, [alice]);
});

test('venue QR retrieval, sharing and local erasure are owner scoped', async () => {
  const keys = new Map();
  const secure = new Map();
  const shared = [];
  const adapter = load('data/venue-codes.ts', {
    zod: { z }, '@/domain/invitation': invitation, '@/core/config/env': { env: { EXPO_PUBLIC_INVITE_BASE_URL: 'https://example.invalid' } },
    'expo-secure-store': {
      setItemAsync: async (name, value) => secure.set(name, value),
      getItemAsync: async (name) => secure.get(name), deleteItemAsync: async (name) => secure.delete(name),
    },
    'react-native': { Share: { share: async ({ message }) => shared.push(message) } },
    'react-native-mmkv': { createMMKV: () => ({
      getAllKeys: () => [...keys.keys()], set: (name, value) => keys.set(name, value), remove: (name) => keys.delete(name),
    }) },
  });
  await adapter.rememberVenue(alice, journeyID, venueCode);
  assert.ok(!JSON.stringify([...keys]).includes(venueCode));
  assert.equal(invitation.parseInviteCode(await adapter.venueLink(alice, journeyID)), venueCode);
  await assert.rejects(adapter.venueLink(bob, journeyID));
  await assert.rejects(adapter.shareVenue(bob, journeyID));
  await adapter.shareVenue(alice, journeyID);
  assert.equal(shared.length, 1);
  assert.ok(shared[0].includes(venueCode));
  await adapter.rememberVenue(bob, alice, venueCode);
  await adapter.forgetVenues(alice);
  await assert.rejects(adapter.venueLink(alice, journeyID));
  assert.equal(invitation.parseInviteCode(await adapter.venueLink(bob, alice)), venueCode);
  await adapter.forgetVenues(bob, alice);
  assert.equal(secure.size, 0);
});

test('QR scan validates camera input and prefills once without automatically claiming', async () => {
  let granted = false;
  const reads = [];
  const view = screen('invite-scanner', 'InviteScanner', {
    '@/domain/invitation': invitation, 'expo-camera': {
      CameraView: 'camera', useCameraPermissions: () => [{ granted }, async () => ({ granted })],
    },
  });
  const render = () => view.render({ onRead: (value) => reads.push(value) });
  render();
  await assert.rejects(view.mutations[0].mutationFn(), /camera/);
  granted = true;
  for (const data of ['not a QR', 'https://example.invalid/invite#invalid', invitation.invitationLink(venueCode)]) {
    render();
    await view.mutations[0].mutationFn();
    const scanner = propsOf(render()).find((props) => props.onBarcodeScanned);
    assert.deepEqual(scanner.barcodeScannerSettings.barcodeTypes, ['qr']);
    scanner.onBarcodeScanned({ data });
    scanner.onBarcodeScanned({ data });
  }
  assert.deepEqual(reads, [venueCode]);
});

test('meetup audio is optional, requires a text message, and cannot be sealed after an upload error', async () => {
  const calls = [];
  let offline = true;
  const api = {
    uploadMeetupAudio: async () => { calls.push('upload'); if (offline) throw new Error('offline'); },
    sealMeetup: async (_, input) => calls.push(input.audio ? 'audio' : 'text'),
  };
  const view = screen('meetup', 'SealNote', {
    './auth': { useCapsuleSession: () => ({ api }) }, '@/domain/local-draft': localDraft,
    './meetup-recording': { MeetupRecording: 'recorder' },
  });
  const render = () => propsOf(view.render({ id: journeyID, refresh: async () => {} }));
  const seal = () => { render(); return view.mutations[1].mutationFn(); };
  for (const label of ['Vĩ độ', 'Kinh độ']) render().find((props) => props.accessibilityLabel === label).onChangeText('1');
  render().find((props) => props.change).change('temporary');
  await assert.rejects(seal(), /viết lời nhắn/);
  render().find((props) => props.accessibilityLabel === 'Lời nhắn').onChangeText('qa');
  await assert.rejects(seal(), /offline/);
  offline = false;
  await seal();
  render().find((props) => props.change).change();
  await seal();
  assert.deepEqual(calls, ['upload', 'upload', 'audio', 'text']);
});

const anniversary = load('domain/anniversary.ts', {});
function reminders() {
  const entries = new Map();
  const state = { granted: true, wait: Promise.resolve(), failures: 0 };
  const api = load('data/anniversaries.native.ts', {
    'react-native': { Platform: { OS: 'android' } },
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: async (_, value) => value },
    'expo-notifications': {
      AndroidImportance: { DEFAULT: 3 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
      SchedulableTriggerInputTypes: { YEARLY: 'yearly' },
      setNotificationChannelAsync: async () => {},
      requestPermissionsAsync: async () => ({ granted: state.granted }),
      scheduleNotificationAsync: async item => {
        await state.wait;
        entries.set(item.identifier, item);
        return item.identifier;
      },
      getAllScheduledNotificationsAsync: async () => Array.from(entries.values()),
      cancelScheduledNotificationAsync: async key => {
        if (state.failures > 0) { state.failures--; throw new Error('native cancel failed'); }
        return entries.delete(key);
      },
    },
    '@/domain/anniversary': anniversary,
  });
  return { state, entries, api };
}

test('reminder cancellation recovers after a temporary native failure', async () => {
  const { state, entries, api } = reminders();
  await api.setAnniversary(alice, 'meetup', journeyID, new Date().toISOString(), true);
  state.failures = 1;
  await api.clearAnniversaries();
  assert.equal(entries.size, 0);
});

test('a full venue can be revoked before a guest deletes their account', () => {
  const view = screen('journey-card', 'JourneyCard', {
    'react-native': { useWindowDimensions: () => ({ width: 400 }) },
    'react-native-qrcode-svg': {}, '@/data/venue-codes': {}, './journal': {},
  });
  const item = { kind: 'venue', id: journeyID, claimed: 50, found: 0, opened: 0, unlock_at: new Date().toISOString() };
  const actions = revoked => propsOf(view.render({ item: { ...item, revoked }, owner: alice, updatedAt: Date.now() }))
    .map(props => props.label).filter(Boolean);
  assert.deepEqual(actions(false), ['Thu hồi mã QR']);
  assert.deepEqual(actions(true), []);
});

test('revocation updates a QR code on every cached journey page and preserves the cursors', async () => {
  const client = new QueryClient();
  const item = { kind: 'venue', id: journeyID, revoked: false };
  const other = { ...item, id: 'other' };
  const keys = [['journeys', null], ['journeys', 'page-two']];
  for (const key of keys) client.setQueryData(key, { items: [other, item], next_cursor: 'next' });
  let revoke;
  const view = screen('journey-card', 'JourneyCard', {
    './auth': { useCapsuleSession: () => ({ api: { revokeJourney: async id => assert.equal(id, item.id) } }) },
    '@tanstack/react-query': {
      useQueryClient: () => client,
      useMutation: options => { revoke = options.mutationFn; return {}; },
    },
    'react-native': { useWindowDimensions: () => ({ width: 400 }) },
    'react-native-qrcode-svg': {}, '@/data/venue-codes': { forgetVenues: async () => {} }, './journal': {},
  });
  view.render({ item, owner: alice, updatedAt: Date.now() });
  await revoke('revoke');
  for (const key of keys) {
    assert.deepEqual(client.getQueryData(key), { items: [other, { ...item, revoked: true }], next_cursor: 'next' });
    assert.ok(client.getQueryState(key).isInvalidated);
  }
});

test('the public journey ID cannot be reused as a claim code', async () => {
  await assert.rejects(journeyEditor('venue', journeyID).prepare(), /mã riêng/);
  const valid = await journeyEditor('venue').prepare();
  assert.equal(journey.journeyRequestSchema.safeParse({ ...valid.request, code: journeyID }).success, false);
});

test('annual opt-in handles leap day, invalid dates and denied access', async () => {
  const { state, entries, api } = reminders();
  const opened = new Date(2024, 1, 29, 15, 24).toISOString();
  assert.deepEqual(anniversary.anniversaryTime(opened), { month: 1, day: 28, hour: 15, minute: 24 });
  assert.throws(() => anniversary.anniversaryTime('unknown'));
  state.granted = false;
  await assert.rejects(api.setAnniversary(alice, 'capsule', journeyID, opened, true));
  assert.equal(entries.size, 0);
  state.granted = true;
  for (const kind of ['capsule','meetup']) await api.setAnniversary(alice, kind, journeyID, opened, true);
  assert.equal(entries.size, 2);
  assert.equal(await api.anniversaryEnabled(bob, 'capsule', journeyID), false);
  const notice = Array.from(entries.values())[0];
  assert.equal(notice.trigger.type, 'yearly');
  assert.ok(!JSON.stringify(notice.content).includes(journeyID));
  await api.setAnniversary(alice, 'capsule', journeyID, opened, false);
  assert.equal(await api.anniversaryEnabled(alice, 'meetup', journeyID), true);
  assert.equal(await api.anniversaryEnabled(alice, 'capsule', journeyID), false);
});

test('logout cancels pending and existing anniversaries without touching other notifications', async () => {
  const { state, entries, api } = reminders();
  entries.set('nearby', { identifier: 'nearby' });
  const opened = new Date().toISOString();
  await api.setAnniversary(alice, 'capsule', journeyID, opened, true);
  const gate = Promise.withResolvers();
  state.wait = gate.promise;
  const racing = api.setAnniversary(alice, 'meetup', journeyID, opened, true);
  await setImmediate();
  await api.clearAnniversaries();
  gate.resolve();
  assert.equal(await racing, false);
  assert.deepEqual([...entries.keys()], ['nearby']);
});

test('only opened memories can include paired notes, timestamps or audio links', () => {
  const { meetupDetailSchema } = load('domain/meetup.ts', { zod: { z }, './capsule': capsule });
  const date = new Date().toISOString();
  const item = {
    id: journeyID, is_creator: true, partner_username: 'bob', starts_at: date, ends_at: date,
    sealed: true, partner_sealed: true, visited: true, partner_visited: false, state: 'waiting',
    center: { latitude: 0, longitude: 0 }, radius_m: 50,
  };
  const pair = { message: 'a', my_message: 'b', opened_at: date, audio_url: 'https://example.test/a', my_audio_url: 'https://example.test/b' };
  assert.ok(meetupDetailSchema.safeParse(item).success);
  for (const [key, value] of Object.entries(pair)) {
    assert.equal(meetupDetailSchema.safeParse({ ...item, [key]: value }).success, false);
  }
  assert.ok(meetupDetailSchema.safeParse({ ...item, ...pair, state: 'opened', partner_visited: true }).success);
});

test('a delayed 401 uses a newer access token, while invalid_grant ends the session', async () => {
  let attempts = 0;
  class TokenError extends Error { code = 'invalid_grant'; }
  const session = load('data/session.ts', {
    'react-native-mmkv': sessionFlags(),
    './anniversaries': { clearAnniversaries: async () => {} },
    '@/core/config/env': { env: {} },
    'expo-auth-session': { TokenError, refreshAsync: async () => {
      if (++attempts > 1) throw new TokenError();
      return { accessToken: 'second', refreshToken: 'new', issuedAt: Date.now()/1000, expiresIn: 300 };
    } },
    'expo-secure-store': { setItemAsync: async () => {}, deleteItemAsync: async () => {} },
  });
  await session.acceptSession({ accessToken: 'first', refreshToken: 'old', issuedAt: 0 });
  const tokens = await Promise.all([session.accessToken({}), session.accessToken({})]);
  assert.deepEqual(tokens, ['second', 'second']);
  assert.equal(await session.accessToken({}, true, 'first'), 'second');
  assert.equal(attempts, 1);
  assert.equal(await session.accessToken({}, true, 'second'), null);
  assert.equal(await session.accessToken({}), null);
  assert.equal(attempts, 2);
});

test('a stalled recipient lookup times out even during response decoding and can retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { createAPI } = load('data/api.ts', {
    'expo/fetch': {}, 'expo-file-system': {}, zod: { z },
    './session': { sessionRevision: () => 0, accessToken: async () => 'qa' },
    '@/core/config/env': { env: { EXPO_PUBLIC_API_BASE_URL: 'https://example.invalid' } },
    '@/domain/capsule': capsule, '@/domain/community': {}, '@/domain/pagination': pagination,
    '@/domain/invitation': {}, '@/domain/meetup': {}, '@/domain/safety': {}, '@/domain/journey': {},
  });
  const api = createAPI({});
  const slow = Promise.withResolvers();
  let first;
  const account = { id: bob, username: 'bob' };
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    if (first) return Response.json(account);
    first = init.signal;
    return { ok: true, json: () => slow.promise };
  });
  const expired = assert.rejects(api.recipient('bob'), /Quá thời gian chờ/);
  await setImmediate();
  t.mock.timers.tick(30_000);
  assert.ok(first?.aborted);
  await expired;
  assert.deepEqual(await api.recipient('bob'), account);
  slow.resolve({ id: alice, username: 'alice' });
});

test('first steps stay available after exploring, only explicit dismissal persists', () => {
  const calls = [];
  let visible = true;
  const { FirstSteps } = load('presentation/first-steps.tsx', {
    react: { useState: () => [visible, value => { visible = value; }] },
    'react/jsx-runtime': jsx, 'react-native': { View: 'View', Pressable: 'Pressable', Text: 'Text' },
    'expo-router': { router: { push: path => calls.push(path) } },
    '@/data/auth-onboarding': { finishFirstSteps: owner => calls.push(owner) },
    './journal': { JournalLink: 'JournalLink' }, './ui': { font: {}, palette: {}, Caption: 'Caption', Heading: 'Heading' },
  });
  const actions = FirstSteps({ owner: alice }).props.children.filter(node => node.props.onPress);
  for (const link of actions.filter(node => node.type === 'JournalLink')) link.props.onPress();
  assert.deepEqual(calls, ['/create', '/edit-profile', '/invite']);
  assert.ok(visible);
  actions.find(node => node.type === 'Pressable').props.onPress();
  assert.equal(calls.at(-1), alice);
  assert.equal(FirstSteps({ owner: alice }), null);
});

test('stalled media upload aborts without replaying a POST when native fetch finishes late', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const late = Promise.withResolvers();
  const signals = [];
  const { createAPI } = load('data/api.ts', {
    'expo/fetch': { fetch: (_, init) => { signals.push(init.signal); return late.promise; } },
    'expo-file-system': { File: class extends Blob { constructor() { super(['image']); } } },
    zod: { z }, './session': { sessionRevision: () => 0, accessToken: async () => 'qa' },
    '@/core/config/env': { env: { EXPO_PUBLIC_API_BASE_URL: 'https://example.invalid' } },
    '@/domain/capsule': { uploadSchema: z.object({ url: z.url(), fields: z.object({}) }) },
    '@/domain/community': {}, '@/domain/pagination': pagination,
    '@/domain/invitation': {}, '@/domain/meetup': {}, '@/domain/safety': {}, '@/domain/journey': {},
  });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ url: 'https://example.invalid', fields: {} }));
  const failed = assert.rejects(createAPI({}).upload('draft', 'photo', 'file:///photo'), /Tải tệp quá lâu/);
  await setImmediate();
  t.mock.timers.tick(89_999);
  assert.equal(signals[0].aborted, false);
  t.mock.timers.tick(1);
  await failed;
  assert.equal(signals[0].aborted, true);
  late.resolve({ ok: true });
  await setImmediate();
  assert.equal(signals.length, 1);
});

test('an unresponsive shared refresh releases all waiters and ignores a late token after retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const late = Promise.withResolvers();
  let calls = 0, saved = 'initial';
  const session = load('data/session.ts', {
    'react-native-mmkv': sessionFlags(),
    './anniversaries': { clearAnniversaries: async () => {} },
    '@/core/config/env': { env: {} },
    'expo-auth-session': { TokenError: class extends Error {}, refreshAsync: async () => {
      if (++calls === 1) return late.promise;
      return { accessToken: 'retry', refreshToken: 'new', issuedAt: Date.now()/1000, expiresIn: 300 };
    } },
    'expo-secure-store': { getItemAsync: async () => saved, setItemAsync: async (_, value) => { saved = value; } },
  });
  const first = Promise.allSettled([session.accessToken({}), session.accessToken({})]);
  await setImmediate();
  t.mock.timers.tick(25_000);
  assert.deepEqual((await first).map(item => item.status), ['rejected', 'rejected']);
  assert.equal(calls, 1);
  assert.equal(saved, 'initial');
  assert.equal(await session.accessToken({}), 'retry');
  late.resolve({ accessToken: 'late', refreshToken: 'obsolete' });
  await setImmediate();
  assert.equal(await session.accessToken({}), 'retry');
  assert.equal(saved, 'new');
  assert.equal(calls, 2);
});

test('receipt lookup bounds stalled decoding and retries without a session or receipt in the URL', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { deletionConfirmed } = load('data/api.ts', {
    'expo/fetch': {}, 'expo-file-system': {}, zod: { z }, './session': {},
    '@/core/config/env': { env: { EXPO_PUBLIC_API_BASE_URL: 'https://example.invalid/' } },
    '@/domain/capsule': capsule, '@/domain/community': {}, '@/domain/pagination': pagination,
    '@/domain/invitation': {}, '@/domain/meetup': {}, '@/domain/safety': await import('../src/domain/safety.ts'),
    '@/domain/journey': {},
  });
  const stalled = Promise.withResolvers();
  let calls = 0, signal;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://example.invalid/v1/account/deletion/receipt');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { receipt: alice });
    assert.equal(init.headers.Authorization, undefined);
    if (++calls === 1) {
      signal = init.signal;
      return { ok: true, json: () => stalled.promise };
    }
    return Response.json({ confirmed: false });
  });
  const expired = assert.rejects(deletionConfirmed(alice), /Quá thời gian/);
  await setImmediate();
  t.mock.timers.tick(30_000);
  stalled.resolve({ confirmed: true });
  await expired;
  assert.equal(signal.aborted, true);
  assert.equal(calls, 1);
  assert.equal(await deletionConfirmed(alice), false);
  await assert.rejects(deletionConfirmed('invalid'));
  assert.equal(calls, 2);
});

test('canceling the camera keeps the draft and the library can still save a photo', async () => {
  const saved = [];
  const released = [];
  const { selectDraftPhoto } = load('data/draft-media.ts', {
    react: {}, 'expo-audio': {},
    'expo-image-picker': {
      requestCameraPermissionsAsync: async () => ({ granted: true }),
      launchCameraAsync: async () => ({ canceled: true, assets: null }),
      launchImageLibraryAsync: async () => ({ assets: [{ uri: 'file:///input', width: 800 }] }),
    },
    'expo-image-manipulator': {
      SaveFormat: { JPEG: 'jpeg' },
      ImageManipulator: { manipulate: () => ({
        renderAsync: async () => ({
          saveAsync: async () => ({ uri: 'file:///output.jpg' }),
          release: () => released.push('image'),
        }),
        release: () => released.push('manipulator'),
      }) },
    },
  });
  const save = async uri => { saved.push(uri); };
  await selectDraftPhoto('camera', save);
  assert.deepEqual(saved, []);
  await selectDraftPhoto('library', save);
  assert.deepEqual(saved, ['file:///output.jpg']);
  assert.deepEqual(released, ['image', 'manipulator']);
});

test('unavailable camera and library keep native details private and preserve the draft', async () => {
  let granted = false;
  let attempts = 0;
  const unavailable = async () => {
    attempts++;
    throw new Error('Failed to resolve activity for private file');
  };
  const { selectDraftPhoto } = load('data/draft-media.ts', {
    react: {}, 'expo-audio': {}, 'expo-image-manipulator': {},
    'expo-image-picker': {
      requestCameraPermissionsAsync: async () => ({ granted }),
      launchCameraAsync: unavailable,
      launchImageLibraryAsync: unavailable,
    },
  });
  const save = () => assert.fail('must preserve existing photo');
  await assert.rejects(selectDraftPhoto('camera', save), { message: 'Hãy cấp quyền camera.' });
  assert.equal(attempts, 0);
  granted = true;
  await assert.rejects(selectDraftPhoto('camera', save), { message: 'Không thể mở camera. Hãy chọn ảnh từ thư viện.' });
  await assert.rejects(selectDraftPhoto('library', save), { message: 'Không thể mở thư viện ảnh. Hãy thử lại.' });
  assert.equal(attempts, 2);
});

test('recorder handles denied permission, native start failure and retry without losing the draft', async () => {
  let granted = false, blocked = true, modeUnavailable = true;
  const modes = [], saved = [];
  const recorder = {
    isRecording: false, uri: 'file:///qa.m4a',
    prepareToRecordAsync: async () => {},
    record({ forDuration }) {
      assert.equal(forDuration, 30);
      if (blocked) throw new Error('AudioRecorder.record failed');
      this.isRecording = true;
    },
    async stop() { this.isRecording = false; },
  };
  const { useDraftRecorder } = load('data/draft-media.ts', {
    react: { useRef: current => ({ current }) },
    'expo-image-manipulator': {}, 'expo-image-picker': {},
    'expo-audio': {
      RecordingPresets: { HIGH_QUALITY: {} },
      AudioModule: { requestRecordingPermissionsAsync: async () => ({ granted }) },
      setAudioModeAsync: async mode => {
        modes.push(mode.allowsRecording);
        if (modeUnavailable) throw new Error('native audio mode unavailable');
      },
      useAudioRecorder: () => recorder, useAudioRecorderState: () => recorder,
    },
  });
  const { toggle } = useDraftRecorder(uri => saved.push(uri));
  await assert.rejects(toggle(), /Hãy cấp quyền micrô/);
  assert.deepEqual(modes, []);
  granted = true;
  const failure = { message: 'Không thể bắt đầu ghi âm. Hãy kiểm tra quyền micrô và thử lại.' };
  await assert.rejects(toggle(), failure);
  assert.deepEqual(modes.splice(0), [true, false]);
  assert.deepEqual(saved, []);
  modeUnavailable = false;
  await assert.rejects(toggle(), failure);
  assert.deepEqual(modes, [true, false]);
  assert.deepEqual(saved, []);
  blocked = false;
  await toggle();
  await toggle();
  assert.deepEqual(modes, [true, false, true, false]);
  assert.deepEqual(saved, [recorder.uri]);
});
