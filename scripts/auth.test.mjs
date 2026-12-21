import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import { z } from 'zod';

function load(file, adapters = {}, env = {}) {
  const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { fileName: file, compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  new Function('exports', 'require', 'process', outputText)(exports, name => adapters[name] ?? {}, { env });
  return exports;
}

const domain = load('src/domain/auth.ts', { zod: { z } });
const issuer = 'https://geo.example.test/auth/realms/capsules';
const authorizationEndpoint = issuer + '/protocol/openid-connect/auth';
const discovery = { authorizationEndpoint, tokenEndpoint: issuer + '/protocol/openid-connect/token' };

test('invalid or missing build metadata hides optional methods on both platforms', () => {
  const none = { apple: false, google: false, recovery: false, registration: false };
  for (const os of ['ios', 'android']) {
    for (const bad of [undefined, null, {}, { ...none, apple: 'true', google: true }]) {
      assert.deepEqual(domain.accountOptions(bad, os), none);
    }
  }
  const googleOnly = { ...none, google: true };
  assert.deepEqual(domain.accountOptions(googleOnly, 'ios'), none);
  assert.deepEqual(domain.accountOptions(googleOnly, 'android'), googleOnly);
  const all = { google: true, apple: true, registration: true, recovery: true };
  for (const os of ['ios', 'android']) assert.deepEqual(domain.accountOptions(all, os), all);
});

test('only production builds opt into providers and beta ignores even a shared environment', () => {
  const url = 'https://geo.example.test';
  const options = (variant, overrides = {}) => load('app.config.ts', {}, {
    APP_VARIANT: variant, GEO_BETA_ORIGIN: url, EXPO_PUBLIC_INVITE_BASE_URL: url,
    EXPO_PUBLIC_OIDC_ISSUER: issuer, EXPO_PUBLIC_API_BASE_URL: url, ...overrides,
  }).default.extra.account;
  const flags = { AUTH_REGISTRATION: 'true', AUTH_RECOVERY: 'true', AUTH_GOOGLE: 'true', AUTH_APPLE: 'true' };
  const none = { registration: false, recovery: false, google: false, apple: false };
  assert.deepEqual(options('beta', flags), none);
  assert.deepEqual(options('local', flags), { ...none, registration: true, recovery: true });
  assert.deepEqual(options('production'), none);
  assert.deepEqual(options('production', flags), { registration: true, recovery: true, google: true, apple: true });
  assert.throws(() => options('production', { EXPO_PUBLIC_OIDC_ISSUER: 'http://localhost:18081' }));
});

test('beta remains invitation-only and both realms require the code flow', () => {
  for (const file of ['realm', 'beta-realm']) {
    const realm = JSON.parse(readFileSync(new URL('../infra/keycloak/' + file + '.json', import.meta.url)));
    const lab = file === 'realm';
    assert.equal(realm.registrationAllowed, lab);
    assert.equal(realm.resetPasswordAllowed, lab);
    assert.equal(realm.loginWithEmailAllowed, true);
    assert.equal(realm.duplicateEmailsAllowed, false);
    assert.equal(realm.loginTheme, 'geo');
    assert.equal(realm.emailTheme, 'geo');
    const client = realm.clients.find(c => c.clientId === 'capsule-mobile');
    assert.equal(client.directAccessGrantsEnabled, false);
    assert.deepEqual(client.redirectUris, ['com.geotimecapsule.app://oauthredirect']);
    assert.equal(client.attributes['pkce.code.challenge.method'], 'S256');
  }
});

function flow(options = {}) {
  let revision = 1;
  const calls = {};
  const auth = load('src/data/auth-flow.ts', {
    '@/core/config/env': { env: { EXPO_PUBLIC_OIDC_CLIENT_ID: 'capsule-mobile', EXPO_PUBLIC_OIDC_ISSUER: issuer } },
    '@/domain/auth': domain,
    'expo-web-browser': {
      openAuthSessionAsync: async (url, redirect) => {
        calls.browserLogout = { url: new URL(url), redirect };
        return { type: options.result ?? 'success' };
      },
    },
    './session': {
      sessionRevision: () => revision,
      acceptSession: async token => { calls.accepted = token; },
    },
    'expo-auth-session': {
      ResponseType: { Code: 'code' },
      AuthRequest: class {
        constructor(config) { calls.config = config; this.state = 'expected'; this.codeVerifier = options.verifier ?? 'proof'; }
        async promptAsync(target) {
          calls.target = target;
          if (options.interrupt === 'prompt') revision++;
          return { type: options.result ?? 'success', params: { state: 'expected', code: 'code', ...options.params } };
        }
      },
      exchangeCodeAsync: async (params, doc) => {
        assert.equal(doc, discovery);
        calls.exchange = params;
        if (options.interrupt === 'exchange') revision++;
        if (options.offline) throw Error('offline');
        return { granted: true };
      },
    },
  });
  return { ...auth, calls };
}

test('every account entry preserves PKCE, locale, issuer path, and the mobile redirect', async () => {
  for (const method of ['login', 'register', 'recover', 'google', 'apple']) {
    const { authenticate, calls, redirectUri } = flow();
    assert.equal(await authenticate(discovery, method), true);
    assert.equal(redirectUri, 'com.geotimecapsule.app://oauthredirect');
    assert.equal(calls.config.responseType, 'code');
    assert.equal(calls.config.usePKCE, true);
    const extraParams = { kc_locale: 'vi' };
    if (method === 'register') extraParams.prompt = 'create';
    if (method === 'google' || method === 'apple') extraParams.kc_idp_hint = method;
    assert.deepEqual(calls.config.extraParams, extraParams);
    assert.equal(calls.target.authorizationEndpoint, method === 'recover'
      ? issuer + '/protocol/openid-connect/forgot-credentials' : authorizationEndpoint);
    assert.deepEqual(calls.exchange, {
      clientId: 'capsule-mobile', code: 'code', redirectUri, extraParams: { code_verifier: 'proof' },
    });
    assert.equal(calls.accepted.granted, true);
  }
});

test('cancel, stale callbacks and login interrupted by account changes cannot restore a session', async () => {
  for (const options of [{ result: 'cancel' }, { result: 'dismiss' }, { interrupt: 'prompt' }, { interrupt: 'exchange' }]) {
    const { authenticate, calls } = flow(options);
    assert.equal(await authenticate(discovery, 'login'), false);
    assert.equal(calls.accepted, undefined);
    if (options.interrupt !== 'exchange') assert.equal(calls.exchange, undefined);
  }
});

test('unexpected endpoint, invalid state, missing code or verifier, and exchange failure never sign in', async () => {
  for (const endpoint of [undefined, 'https://example.org/auth', authorizationEndpoint + '?redirect=other']) {
    const { authenticate, calls } = flow();
    await assert.rejects(authenticate({ authorizationEndpoint: endpoint }, 'recover'));
    assert.deepEqual(calls, {});
  }
  for (const options of [{ result: 'error' }, { params: { state: 'other' } }, { params: { code: '' } },
    { verifier: '' }, { offline: true }]) {
    const { authenticate, calls } = flow(options);
    await assert.rejects(authenticate(discovery, 'register'));
    assert.equal(calls.accepted, undefined);
    if (!options.offline) assert.equal(calls.exchange, undefined);
  }
});

test('browser sign-out works before the app has a token and cannot send an ID token to another issuer', async () => {
  const endpoint = issuer + '/protocol/openid-connect/logout';
  const { endBrowserSession, redirectUri, calls } = flow();
  for (const endSessionEndpoint of [undefined, 'https://elsewhere.test/logout']) {
    await assert.rejects(endBrowserSession({ endSessionEndpoint }, 'test-only'));
    assert.equal(calls.browserLogout, undefined);
  }
  assert.equal(await endBrowserSession({ endSessionEndpoint: endpoint }), true);
  const { url, redirect } = calls.browserLogout;
  assert.equal(url.origin + url.pathname, endpoint);
  assert.equal(redirect, redirectUri);
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: 'capsule-mobile', post_logout_redirect_uri: redirectUri,
  });
  const cancelled = flow({ result: 'cancel' });
  assert.equal(await cancelled.endBrowserSession({ endSessionEndpoint: endpoint }, 'test-only'), false);
  assert.equal(cancelled.calls.browserLogout.url.searchParams.get('id_token_hint'), 'test-only');
});

test('interrupted profile sign-out still clears the app session and offers a browser retry', async () => {
  for (const failed of [true, false]) {
    const slots = [];
    let next, effects, cleared = 0;
    const api = {};
    const gate = load('src/presentation/auth.tsx', {
      'react/jsx-runtime': jsx,
      react: {
        createContext: () => ({ Provider: 'session' }),
        useState(value) {
          const i = next++;
          if (!(i in slots)) slots[i] = value;
          return [slots[i], updated => { slots[i] = updated; }];
        },
        useMemo: run => run(), useRef: current => ({ current }), useCallback: fn => fn,
        useEffect: effect => effects.push(effect),
      },
      'react-native': { Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) } },
      'expo-web-browser': { maybeCompleteAuthSession() {} },
      'expo-auth-session': { fetchDiscoveryAsync: async () => ({ ...discovery, endSessionEndpoint: issuer + '/protocol/openid-connect/logout' }) },
      '@/core/config/env': { env: { EXPO_PUBLIC_OIDC_ISSUER: issuer } },
      '@/data/api': { createAPI: () => api },
      '@/data/auth-flow': { endBrowserSession: async () => { if (failed) throw Error('offline'); return false; } },
      '@/data/session': { accessToken: async () => 'local', currentIDToken: () => undefined, clearSession: async () => { cleared++; } },
      '@/data/push': { releaseNotificationDevice: async () => {} },
      '@/data/nearby-alerts': { setAlerts: async () => {} },
      './auth-welcome': { AuthWelcome: 'welcome' },
    });
    function render() {
      next = 0;
      effects = [];
      return gate.AuthGate({}).type({});
    }
    render();
    const stop = effects[0]();
    await new Promise(resolve => setImmediate(resolve));
    const session = render().props.value;
    await session.signOut();
    assert.equal(cleared, 1);
    const screen = render();
    assert.equal(screen.type, 'welcome');
    assert.equal(typeof screen.props.closeBrowserSession, 'function');
    assert.match(screen.props.status, /trình duyệt/);
    stop();
  }
});

test('first steps are per account, removable on deletion and optional when storage fails', () => {
  const storage = new Map();
  const steps = load('src/data/auth-onboarding.ts', {
    'react-native-mmkv': { createMMKV: () => ({
      getBoolean: id => { if (id === 'unavailable') throw Error(); return storage.get(id); },
      set: (id, value) => storage.set(id, value), remove: id => storage.delete(id),
    }) },
  });
  assert.ok(steps.needsFirstSteps('a'));
  steps.finishFirstSteps('a');
  assert.ok(!steps.needsFirstSteps('a'));
  assert.ok(steps.needsFirstSteps('b'));
  steps.forgetFirstSteps('a');
  assert.ok(steps.needsFirstSteps('a'));
  assert.ok(!steps.needsFirstSteps('unavailable'));
});
