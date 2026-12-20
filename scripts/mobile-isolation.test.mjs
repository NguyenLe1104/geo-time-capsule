import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';
import { inboxLabels } from '../src/domain/mailbox.ts';

function load(name, modules) {
  const source = readFileSync(new URL('../src/' + name + '.tsx', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName: name + '.tsx',
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, key => modules[key] ?? {});
  return exports;
}

// Capture screen callbacks without starting Metro. Each mount owns a new set of hooks.
function screen(name, adapters, effect = () => {}) {
  let state, index;
  const modules = {
    'react/jsx-runtime': jsx,
    react: {
      useEffect: effect,
      useCallback: fn => fn,
      useState(initial) {
        const slots = state;
        const key = index++;
        if (!(key in slots)) slots[key] = typeof initial === 'function' ? initial() : initial;
        return [slots[key], value => { slots[key] = value; }];
      },
    },
    '@/presentation/ui': { palette: {} },
    '@/domain/mailbox': { inboxLabels },
    'expo-router': { useIsFocused: () => true },
    ...adapters,
  };
  const pages = load('presentation/list-pages', modules);
  modules['@/presentation/list-pages'] = pages;
  const exports = load('app/' + name, modules);
  return () => {
    const slots = [];
    return () => {
      state = slots;
      index = 0;
      return exports.default().props.children.flatMap(node => node?.type === jsx.Fragment
        ? node.props.children.flat() : [node]).filter(Boolean).flatMap(node =>
        node.type === pages.PageControls ? node.type(node.props)?.props.children.filter(Boolean) ?? [] : node);
    };
  };
}

function explore(alerts = false, lifecycle = {}) {
  let nearby, gps, focus;
  const mount = screen('(journal)/explore', {
    'react-native': { AppState: lifecycle.appState },
    '@/data/location': { LocationPermissionError: class extends Error {}, ...lifecycle.location },
    'expo-router': { useFocusEffect: callback => { focus = callback; } },
    '@/data/nearby-alerts': { alertsEnabled: () => alerts, monitor: lifecycle.monitor },
    '@/presentation/auth': { useCapsuleSession: () => ({ api: {} }) },
    '@tanstack/react-query': {
      useMutation(options) {
        if (options.onSuccess && !gps) gps = options.onSuccess;
        return { mutate: options.mutationFn };
      },
      useQuery(options) {
        if (options.queryKey[0] === 'nearby') {
          nearby = options;
          return { data: lifecycle.cards };
        }
        return options.queryKey[0] === 'profile' ? lifecycle.profile ?? { data: {} } : {};
      },
    },
  }, lifecycle.effect);
  const first = mount();
  first();
  const blur = focus();
  const sample = { point: { latitude: 0, longitude: 0 } };
  gps(sample);
  return { mount, first, blur, focus: () => focus(), lateGPS: () => gps(sample), nearby: () => nearby };
}

test('a failed profile can be retried directly in Explore before using GPS', () => {
  let retries = 0;
  const profile = { error: new Error('offline'), isError: true, refetch: () => retries++ };
  const { first, nearby } = explore(false, { profile });
  const button = label => first().find(node => node.props.label === label);
  assert.equal(button('Cập nhật vị trí').props.disabled, true);
  assert.equal(nearby().enabled, false);
  assert.ok(first().some(node => node.props.error === profile.error));
  button('Tải lại hồ sơ').props.onPress();
  assert.equal(retries, 1);
  Object.assign(profile, { data: {}, error: null, isError: false });
  assert.equal(button('Tải lại hồ sơ'), undefined);
  assert.ok(!button('Cập nhật vị trí').props.disabled);
  assert.equal(nearby().enabled, true);
});

test('fresh Explore never starts nearby with the last account’s location, even after a late GPS result', async () => {
  const { first, mount, nearby, lateGPS, focus } = explore();
  first();
  const profile = screen('profile', {
    '@/presentation/auth': { useCapsuleSession: () => ({
      api: {}, signOut: async () => { throw new Error('browser unavailable'); },
    }) },
    '@/presentation/community': { useCommunityProfile: () => ({}) },
    '@tanstack/react-query': { useQuery: () => ({}), useMutation: ({ mutationFn }) => ({ mutate: mutationFn }) },
  })();
  const logout = profile().find(node => node.props.label === 'Đăng xuất');
  assert.equal(nearby().enabled, true);
  await assert.rejects(logout.props.onPress(), /browser unavailable/);
  const second = mount();
  second();
  focus();
  second();
  assert.equal(nearby().enabled, false);
  lateGPS();
  second();
  assert.equal(nearby().enabled, false);
  assert.equal(nearby().queryKey[1], null);
});

test('explore resumes silently, coalesces active events and discards late locations after cleanup', async () => {
  let resume, finish, cleanup;
  let reads = 0;
  const { first, nearby } = explore(true, {
    effect: fn => { cleanup = fn() ?? cleanup; },
    appState: { addEventListener: (_, listener) => {
      resume = listener;
      return { remove() {} };
    } },
    location: {
      currentLocation: () => assert.fail('automatic refresh must not ask for permission'),
      refreshLocation: () => {
        reads++;
        return new Promise(resolve => { finish = resolve; });
      },
    },
  });
  first();
  resume('background');
  assert.equal(reads, 0);
  resume('active');
  resume('active');
  assert.equal(reads, 1);
  cleanup();
  finish({ point: { latitude: 1, longitude: 1 } });
  await new Promise(resolve => setImmediate(resolve));
  first();
  assert.deepEqual(nearby().queryKey[1], { latitude: 0, longitude: 0 });
});

test('GPS refresh does not hide a registration failure when the nearby cards stay unchanged', async () => {
  const failure = new Error('registration failed');
  const lifecycle = {
    cards: [{}],
    monitor: async () => { if (!recovered) throw failure; },
    location: { refreshLocation: async () => ({ point: { latitude: 0, longitude: 0 } }) },
    appState: { addEventListener: (_, listener) => {
      resume = listener;
      return { remove() {} };
    } },
    effect: (fn, dependencies) => {
      if (dependencies[1] === lifecycle.cards) {
        if (registered === lifecycle.cards) return;
        registered = lifecycle.cards;
      }
      fn();
    },
  };
  let resume, registered, recovered = false;
  const { first } = explore(true, lifecycle);
  await new Promise(resolve => setImmediate(resolve));
  const warning = () => first().some(node => node.props?.error === failure);
  assert.ok(warning());
  resume('active');
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(warning());
  recovered = true;
  lifecycle.cards = [{}];
  first();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(warning(), false);
});

test('nearby polling pauses behind other screens unless geofence updates are enabled', () => {
  for (const alerts of [false, true]) {
    const { first, blur, focus, nearby } = explore(alerts);
    function interval() {
      first();
      return nearby().enabled && nearby().refetchInterval;
    }
    assert.equal(interval(), 10_000);
    blur();
    assert.equal(interval(), alerts ? 10_000 : false);
    focus();
    assert.equal(interval(), 10_000);
  }
});

test('a missing profile blocks discard until retry identifies the local draft owner', async () => {
  let mutation;
  const calls = [];
  const item = { capsule_id: 'draft', status: 'pending' };
  const profile = { error: new Error('offline'), refetch: () => calls.push('profile') };
  const api = { discardDraft: () => calls.push('server only') };
  const mount = screen('sent-invitations', {
    '@/presentation/auth': { useCapsuleSession: () => ({ api }) },
    'expo-router': { useLocalSearchParams: () => ({ view: 'invites' }) },
    '@tanstack/react-query': {
      useQueryClient: () => ({}),
      useQuery: ({ queryKey: [key] }) => key === 'profile' ? profile : { data: { items: [item], next_cursor: null }, refetch() {} },
      useMutation: options => { mutation = options.mutationFn; return { isPending: false }; },
    },
    '@/data/drafts': {
      readDraft: (owner, id) => owner === 'alice' ? { id } : undefined,
      discardLocalDraft: async (_, owner, draft) => calls.push([owner, draft.id]),
    },
    '@/data/invitations': { clearSentInvite: async () => {} },
  });
  const render = mount();
  function discardButton(nodes) {
    const card = nodes.find(node => node.props.item === item);
    return card.type(card.props).props.children.find(node => node?.props?.label === 'Bỏ bản nháp');
  }
  const offline = render();
  assert.equal(discardButton(offline).props.disabled, true);
  await assert.rejects(mutation('discard'), /hồ sơ/);
  assert.deepEqual(calls, []);
  offline.find(node => node.props.label === 'Thử lại').props.onPress();
  assert.deepEqual(calls, ['profile']);
  profile.data = { id: 'alice' };
  profile.error = null;
  assert.ok(!discardButton(render()).props.disabled);
  await mutation('discard');
  assert.deepEqual(calls, ['profile', ['alice', 'draft']]);
});

test('inbox follows opaque cursors, retries the same page and restarts at the first page on refresh', () => {
  const first = { capsule_id: 'a', title: 'First', status: 'opened' };
  const last = { capsule_id: 'b', title: 'Last', status: 'due' };
  const requests = [];
  let failed = true;
  const inboxPage = cursor => {
    requests.push(cursor);
    if (!cursor) return { items: [first], next_cursor: 'after-A' };
    if (failed) throw new Error('offline');
    return { items: [last], next_cursor: null };
  };
  const render = screen('(journal)/inbox', {
    '@/presentation/auth': { useCapsuleSession: () => ({ api: { inboxPage } }) },
    '@tanstack/react-query': { useQuery({ queryKey, queryFn }) {
      const refetch = () => queryFn();
      try { return { data: queryFn(), refetch }; }
      catch (error) {
        assert.deepEqual(queryKey, ['inbox', 'after-A']);
        return { error, refetch };
      }
    } },
  })();
  const action = (nodes, label) => nodes.find(node => node.props.label === label)?.props;
  const page1 = render();
  assert.equal(action(page1, 'Trang trước'), undefined);
  action(page1, 'Trang tiếp').onPress();
  const offline = render();
  assert.ok(action(offline, 'Trang trước'));
  failed = false;
  action(offline, 'Thử lại').onPress();
  const page2 = render();
  assert.equal(action(page2, 'Trang tiếp'), undefined);
  assert.deepEqual(page2.filter(node => node.key).map(node => node.key), [last.capsule_id]);
  action(page2, 'Trang trước').onPress();
  action(render(), 'Trang tiếp').onPress();
  action(render(), 'Cập nhật từ đầu').onPress();
  render();
  assert.deepEqual(requests, [undefined, 'after-A', 'after-A', 'after-A', undefined, 'after-A', undefined]);
});

test('only the selected sent tab loads, with separate cursor history and profile on invitations', () => {
  const requests = [];
  const api = { sentPage() {}, invitationsPage() {} };
  const render = screen('sent-invitations', {
    '@/presentation/auth': { useCapsuleSession: () => ({ api }) },
    'expo-router': { useLocalSearchParams: () => ({}) },
    '@tanstack/react-query': { useQuery({ queryKey, enabled }) {
      if (enabled === false) return {};
      requests.push(queryKey);
      return { data: { items: [], next_cursor: queryKey[0] + '-2' } };
    } },
  })();
  render().find(node => node.props.label === 'Trang tiếp').props.onPress();
  render().find(node => node.props.labels).props.onSelect(1);
  render().find(node => node.props.labels).props.onSelect(0);
  render();
  assert.deepEqual(requests, [
    ['sent', null], ['sent', 'sent-2'], ['profile'], ['invitations', null], ['sent', 'sent-2'],
  ]);
});

test('journeys wait for the profile before showing owner controls and disable pagination during fetch', () => {
  let fetching = true;
  const owner = 'alice';
  const item = { id: 'qr', kind: 'venue' };
  const requests = [];
  const api = { journeysPage(cursor) {
    requests.push(cursor);
    return { items: cursor ? [] : [item], next_cursor: cursor ? null : 'next' };
  } };
  const render = screen('journeys/index', {
    '@/presentation/auth': { useCapsuleSession: () => ({ api }) },
    'expo-router': { useFocusEffect() {} },
    '@tanstack/react-query': { useQuery({ queryKey, queryFn }) {
      if (queryKey[0] === 'profile') return fetching ? { isFetching: true } : { data: { id: owner } };
      return { data: queryFn(), dataUpdatedAt: 12, isFetching: fetching };
    } },
  })();
  const loading = render();
  assert.equal(loading.find(node => node.props.label === 'Trang tiếp').props.disabled, true);
  assert.ok(!loading.some(node => node.props.item));
  fetching = false;
  const first = render();
  assert.deepEqual(first.find(node => node.props.item).props, { item, owner, updatedAt: 12 });
  first.find(node => node.props.label === 'Trang tiếp').props.onPress();
  const empty = render();
  assert.ok(empty.some(node => node.props.label === 'Trang trước'));
  assert.ok(!empty.some(node => node.props.item || node.props.label === 'Trang tiếp'));
  assert.deepEqual(requests, [undefined, undefined, 'next']);
});
