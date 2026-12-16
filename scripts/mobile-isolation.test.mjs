import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';

// Capture screen callbacks without starting Metro. Each mount owns a new set of hooks.
function screen(name, adapters) {
  const source = readFileSync(new URL('../src/app/' + name + '.tsx', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName: name + '.tsx',
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  let state, index;
  const modules = {
    'react/jsx-runtime': jsx,
    react: {
      useEffect() {},
      useCallback: fn => fn,
      useState(initial) {
        const slots = state;
        const key = index++;
        if (!(key in slots)) slots[key] = typeof initial === 'function' ? initial() : initial;
        return [slots[key], value => { slots[key] = value; }];
      },
    },
    '@/presentation/ui': { palette: {} },
    ...adapters,
  };
  const exports = {};
  new Function('exports', 'require', outputText)(exports, key => modules[key] ?? {});
  return () => {
    const slots = [];
    return () => {
      state = slots;
      index = 0;
      return exports.default().props.children.flatMap(node => node?.type === jsx.Fragment
        ? node.props.children.flat() : [node]).filter(Boolean);
    };
  };
}

function home(alerts = false) {
  const failedLogout = async () => { throw new Error('browser unavailable'); };
  let nearby, gps, focus;
  const mount = screen('index', {
    'expo-router': { useFocusEffect: callback => { focus = callback; } },
    '@/data/nearby-alerts': { alertsEnabled: () => alerts },
    '@/presentation/auth': { useCapsuleSession: () => ({ api: {}, signOut: failedLogout }) },
    '@tanstack/react-query': {
      useMutation(options) {
        if (options.onSuccess && !gps) gps = options.onSuccess;
        return { mutate: options.mutationFn };
      },
      useQuery(options) {
        if (options.queryKey[0] === 'nearby') nearby = options;
        return options.queryKey[0] === 'profile' ? { data: {} } : {};
      },
    },
  });
  const first = mount();
  first();
  const blur = focus();
  const sample = { point: { latitude: 0, longitude: 0 } };
  gps(sample);
  return { mount, first, blur, focus: () => focus(), lateGPS: () => gps(sample), nearby: () => nearby };
}

test('fresh Home never starts nearby with the last account’s location, even after a late GPS result', async () => {
  const { first, mount, nearby, lateGPS, focus } = home();
  const logout = first().find(node => node.props.label === 'Đăng xuất');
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

test('nearby polling pauses behind other screens unless geofence updates are enabled', () => {
  for (const alerts of [false, true]) {
    const { first, blur, focus, nearby } = home(alerts);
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
      useQuery: ({ queryKey: [key] }) => key === 'profile' ? profile : { data: [item], refetch() {} },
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
