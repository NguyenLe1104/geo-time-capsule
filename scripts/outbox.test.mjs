import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { z } from 'zod';
import * as capsule from '../src/domain/capsule.ts';
import * as policy from '../src/domain/outbox.ts';

const alice = '00000000-0000-4000-8000-000000000001';
const bob = '00000000-0000-4000-8000-000000000002';
const id = '00000000-0000-4000-8000-000000000003';
const code = '00000000-0000-4000-8000-000000000004';
const media = { photo: id + '.jpg', audio: id + '.m4a' };
const compiled = new Map();

class APIError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// Isolate native storage, timers and lifecycle while running the real foreground
// worker and submission code. Reusing store simulates a process restart.
function device(store = new Map()) {
  const state = {
    now: 1_800_000_000_000, revision: 0, store, published: false, invalidated: [], files: true,
    calls: [], foreground: new AbortController(),
  };
  const timers = new Map();
  const app = {
    currentState: 'active',
    addEventListener(_, fn) {
      state.change = (status) => { app.currentState = status; fn(status); };
      return { remove() {} };
    },
  };
  const api = {
    me: async () => ({ id: alice }),
    sendState: async (key) => {
      assert.equal(key, id);
      state.calls.push('check');
      if (!state.created && !state.published) throw new APIError('not_found');
      return { published: state.published, invited: !!state.invited };
    },
    create: async (box) => {
      state.created = box;
      state.calls.push('create');
      return { id: box.id };
    },
    upload: async (_, kind) => state.calls.push(kind),
    publish: async (key) => {
      state.calls.push('publish');
      state.published = true;
      return { id: key };
    },
  };
  const adapters = {
    zod: { z }, './capsule': capsule, '@/domain/outbox': policy,
    './api': { APIError }, '@/data/api': { APIError },
    './session': { sessionRevision: () => state.revision },
    './invitations': {
      saveSentInvite: async (...args) => {
        await state.beforeInvite?.();
        state.invite = args;
        state.afterInvite?.();
      },
      clearSentInvite: async () => { state.invite = undefined; },
    },
    'expo-crypto': {},
    'expo-file-system': {
      Paths: { document: 'private' },
      Directory: class { exists = true; delete() { state.removed = true; } },
      File: class { exists = state.files; constructor(_, name) { this.uri = name; } },
    },
    'react-native-mmkv': { createMMKV: () => ({
      getAllKeys: () => [...store.keys()], getString: (key) => store.get(key),
      set: (key, value) => store.set(key, value), remove: (key) => store.delete(key),
    }) },
    react: { useEffect: (effect) => { state.unmount = effect(); } },
    'react-native': { AppState: app }, 'react/jsx-runtime': {}, './ui': {},
    './auth': { useCapsuleSession: () => ({ api, outboxSignal: state.foreground.signal }) },
    '@tanstack/react-query': {
      useQuery: () => ({ data: { id: alice } }),
      useQueryClient: () => ({ invalidateQueries: ({ queryKey }) => state.invalidated.push(...queryKey) }),
      useMutation: ({ mutationFn, onSuccess }) => ({ mutateAsync: async (input) => {
        const result = await mutationFn(input);
        onSuccess(result);
        return result;
      } }),
    },
  };
  function load(file) {
    if (!compiled.has(file)) {
      const { outputText } = ts.transpileModule(readFileSync(new URL('../src/' + file, import.meta.url), 'utf8'), {
        fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      });
      compiled.set(file, new Function('exports', 'require', 'Date', 'setTimeout', 'clearTimeout', outputText));
    }
    const exports = {};
    compiled.get(file)(exports, (name) => {
      assert.ok(Object.hasOwn(adapters, name), 'Missing ' + name);
      return adapters[name];
    }, class extends Date { static now() { return state.now; } },
    (fn, delay) => { timers.set(fn, state.now + delay); return fn; }, (fn) => timers.delete(fn));
    return exports;
  }
  adapters['./invitation'] = load('domain/invitation.ts');
  const domain = adapters['@/domain/local-draft'] = load('domain/local-draft.ts');
  const drafts = adapters['./drafts'] = adapters['@/data/drafts'] = load('data/drafts.ts');
  const outbox = adapters['@/data/outbox'] = load('data/outbox.ts');
  const { OutboxSync } = load('presentation/outbox.tsx');
  function prepare(overrides = {}) {
    const draft = drafts.saveDraft(alice, {
      ...domain.emptyDraft(id, state.now, 'bob'), title: 'Example', message: 'Hello',
      latitude: '10', longitude: '11', ...overrides,
    });
    const submission = domain.draftDetails(draft);
    if (draft.audience === 'recipient') submission.capsule.recipient_id = bob;
    if (draft.audience === 'invitation') submission.invitationCode = code;
    return { draft, submission };
  }
  const read = () => drafts.readDraft(alice, id);
  const retry = () => outbox.confirmDelivery(alice, read(), read().submission);
  const queue = (overrides) => {
    const { draft, submission } = prepare(overrides);
    return outbox.confirmDelivery(alice, draft, submission);
  };
  async function tick(ms = 0) {
    state.now += ms;
    for (const [fn, at] of [...timers]) {
      if (at <= state.now && timers.delete(fn)) await fn();
    }
  }
  const send = () => outbox.sendQueuedDraft(api, alice, id, state.foreground.signal);
  return { state, api, drafts, outbox, prepare, queue, read, retry, send, tick, mount: OutboxSync };
}

test('only confirmed drafts for the current owner and original capsule ID enter the queue', async () => {
  const { drafts, state, send, prepare, retry, read } = device();
  const { draft, submission } = prepare();
  await send();
  drafts.saveDraft(alice, { ...draft, submission }); // Legacy manual retry.
  await send();
  assert.equal(drafts.hasQueuedDrafts(), false);
  const queued = retry();
  assert.equal(drafts.hasQueuedDrafts(), true);
  drafts.saveDraft(bob, queued);
  assert.deepEqual(drafts.listDrafts(bob), []);
  drafts.saveDraft(alice, { ...queued, submission: undefined });
  await send();
  assert.equal(read(), undefined);
  drafts.saveDraft(alice, { ...queued, submission: { ...submission, capsule: { ...submission.capsule, id: bob } } });
  await send();
  assert.deepEqual(state.calls, []);
});

test('foreground worker wakes after restart and reconciles a lost publish response without another publish', async () => {
  const first = device();
  first.queue();
  const { mount, tick, state, api, read } = device(first.state.store);
  const publish = api.publish;
  api.publish = async (key) => { await publish(key); throw new Error('lost'); };
  mount();
  await tick();
  assert.equal(state.created.recipient_id, bob);
  assert.equal(read().delivery.failures, 1);
  await tick(4999);
  state.change('background');
  await tick(1000);
  assert.deepEqual(state.calls, ['check', 'create', 'publish']);
  state.change('active');
  state.change('active');
  await tick();
  assert.deepEqual(state.calls, ['check', 'create', 'publish', 'check']);
  assert.equal(read(), undefined);
  assert.ok(state.removed && state.invalidated.includes('sent'));
  state.unmount();
});

test('a stale review cannot send a replacement attachment saved in the same millisecond', () => {
  const { drafts, prepare, outbox, read } = device();
  const { draft, submission } = prepare();
  drafts.saveDraft(alice, { ...draft, photo: media.photo });
  assert.throws(() => outbox.confirmDelivery(alice, draft, submission), /đã thay đổi/);
  assert.equal(read().delivery, undefined);
});

test('background interrupts an active send, foreground resumes it once, logout stops future requests', async () => {
  const { queue, mount, tick, api, state, read } = device();
  mount();
  queue(media);
  const started = Promise.withResolvers();
  const upload = api.upload;
  api.upload = async (_, kind, uri, signal) => new Promise((resolve) => {
    started.resolve(signal);
    signal.addEventListener('abort', resolve);
  });
  const work = tick();
  const signal = await started.promise;
  state.change('background');
  await work;
  assert.equal(signal.aborted, true);
  assert.equal(read().delivery.failures, 0);
  api.upload = upload;
  state.change('active');
  await tick();
  assert.deepEqual(state.calls, ['check', 'create', 'check', 'create', 'photo', 'audio', 'publish']);
  queue();
  state.foreground.abort();
  await tick();
  assert.ok(read());
  state.unmount();
});

test('a confirmed photo survives restart during audio upload and only unfinished media gets a fresh ticket', async () => {
  const first = device();
  first.queue(media);
  first.api.upload = async (_, kind) => { if (kind === 'audio') throw new Error('offline'); };
  await first.send();
  assert.deepEqual(first.read().delivery.uploaded, { photo: media.photo });
  const next = device(first.state.store);
  next.state.created = first.state.created;
  next.state.now += 5000;
  assert.equal(await next.send(), 'published');
  assert.deepEqual(next.state.calls, ['check', 'create', 'audio', 'publish']);
  assert.deepEqual(next.state.created, first.state.created);
});

test('invitation recovery reuses the same private code and never publishes or chooses a new recipient', async () => {
  const { api, queue, send, state, read } = device();
  queue({ audience: 'invitation' });
  const calls = [];
  api.createInvitation = async (box, invitation, name) => {
    calls.push([box.id, invitation, name]);
    if (!state.invited) { state.invited = true; throw new Error('lost'); }
    return { id: box.id };
  };
  await send();
  assert.equal(state.created.recipient_id, alice);
  assert.equal(read().submission.invitationCode, code);
  state.now += 5000;
  assert.equal(await send(), 'invited');
  assert.deepEqual(calls, [[id, code, 'bob'], [id, code, 'bob']]);
  assert.deepEqual(state.invite, [id, code]);
  assert.equal(state.published, false);
});

test('account cleanup during a late invitation write does not restore the invitation or local draft', async () => {
  const { drafts, queue, state, api, send, read } = device();
  queue({ audience: 'invitation' });
  api.createInvitation = async () => ({ id });
  state.afterInvite = () => drafts.removeAccountDrafts(alice);
  await send();
  assert.equal(state.invite, undefined);
  assert.equal(read(), undefined);
});

test('a stalled profile request releases the worker at 120 seconds and its late reply cannot send anything', { timeout: 3000 }, async () => {
  const { queue, mount, api, tick, read, state } = device();
  const stalled = Promise.withResolvers();
  const me = api.me;
  api.me = () => stalled.promise;
  mount();
  queue();
  const attempt = tick();
  await tick(120_000);
  await attempt;
  assert.equal(read().delivery.failures, 1);
  assert.equal(read().delivery.nextAt, state.now + 5000);
  api.me = me;
  await tick(5000);
  assert.equal(read(), undefined);
  stalled.resolve({ id: bob });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(state.calls, ['check', 'create', 'publish']);
  assert.equal(state.invalidated.includes('profile'), false);
  state.unmount();
});

test('a late publish reply after pause cannot finish the draft or block its retry', { timeout: 3000 }, async () => {
  const { queue, api, send, read, state, outbox, retry } = device();
  queue();
  const started = Promise.withResolvers();
  const stalled = Promise.withResolvers();
  api.publish = () => { started.resolve(); return stalled.promise; };
  const attempt = send();
  await started.promise;
  outbox.pauseDelivery(alice, id);
  await attempt;
  const queued = retry();
  stalled.resolve({ id });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(read(), queued);
  assert.equal(state.removed, undefined);
  state.published = true;
  assert.equal(await send(), 'published');
});

test('a stalled SecureStore write is shared on retry and cleaned up if the owner was erased', { timeout: 3000 }, async () => {
  for (const erase of [false, true]) {
    const { drafts, queue, api, send, read, tick, state } = device();
    const started = Promise.withResolvers();
    const stalled = Promise.withResolvers();
    let writes = 0;
    state.beforeInvite = () => { writes++; started.resolve(); return stalled.promise; };
    api.createInvitation = async () => { state.invited = true; return { id }; };
    queue({ audience: 'invitation' });
    const attempt = send();
    await started.promise;
    await tick(120_000);
    await attempt;
    assert.equal(read().delivery.failures, 1);
    if (erase) {
      drafts.removeAccountDrafts(alice);
      stalled.resolve();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(state.invite, undefined);
    } else {
      await tick(5000);
      const retry = send();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(writes, 1);
      stalled.resolve();
      assert.equal(await retry, 'invited');
      assert.deepEqual(state.invite, [id, code]);
    }
    assert.equal(read(), undefined);
  }
});

test('pause aborts active upload, prevents concurrent sends and survives restart until explicit retry', async () => {
  const { queue, send, outbox, api, state, read } = device();
  queue(media);
  const started = Promise.withResolvers();
  api.upload = (_, kind, uri, signal) => new Promise((resolve) => {
    started.resolve(signal);
    signal.addEventListener('abort', resolve);
  });
  const work = send();
  const signal = await started.promise;
  await assert.rejects(send(), /đang được xử lý/);
  outbox.pauseDelivery(alice, id);
  assert.equal(signal.aborted, true);
  await work;
  assert.equal(read().delivery.status, 'paused');
  assert.equal(state.published, false);
  const next = device(state.store);
  await next.send();
  assert.deepEqual(next.state.calls, []);
  next.retry();
  assert.equal(await next.send(), 'published');
});

test('logout, account cleanup, pause or session switch during publish never resurrects or removes the draft', async () => {
  for (const action of ['logout', 'delete', 'switch', 'pause']) {
    const { drafts, outbox, queue, api, send, read, state } = device();
    queue();
    api.publish = async () => {
      if (action === 'logout') state.foreground.abort();
      if (action === 'delete') drafts.removeAccountDrafts(alice);
      if (action === 'switch') state.revision++;
      if (action === 'pause') outbox.pauseDelivery(alice, id);
      return { id };
    };
    assert.equal(await send(), undefined);
    if (action === 'delete') assert.equal(read(), undefined);
    else assert.equal(read().delivery.status, action === 'pause' ? 'paused' : 'queued');
  }
});

test('retry budget is persisted, respects backoff, stops after four retries and hides raw failures', async () => {
  const { state, api, queue, read, send, retry } = device();
  queue();
  let calls = 0;
  api.me = async () => { calls++; throw new Error('private'); };
  for (const delay of [5000, 15000, 60000, 180000]) {
    await send();
    assert.equal(read().delivery.nextAt, state.now + delay);
    await send();
    state.now += delay;
  }
  await send();
  await send();
  assert.equal(calls, 5);
  assert.equal(read().delivery.status, 'failed');
  assert.equal(read().delivery.error, 'network');
  assert.equal(retry().delivery.failures, 0);
});

test('a mismatched profile cannot change or send another account’s queued draft', async () => {
  const { queue, mount, tick, api, state, read } = device();
  queue();
  const original = read();
  api.me = async () => ({ id: bob });
  mount();
  await tick();
  await tick();
  assert.deepEqual(read(), original);
  assert.deepEqual(state.invalidated, ['profile']);
  assert.deepEqual(state.calls, []);
  state.unmount();
});

test('invalid media, a restricted account, expired credentials or wrong response ID stops delivery safely', async () => {
  for (const failure of ['invalid_media', 'account_restricted', 'unauthorized', 'conflict']) {
    const { queue, send, api, state, read } = device();
    queue(media);
    if (failure === 'invalid_media') state.files = false;
    if (failure === 'account_restricted') api.create = async () => { throw new APIError(failure); };
    if (failure === 'unauthorized') api.me = async () => { throw new APIError(failure); };
    if (failure === 'conflict') api.create = async () => ({ id: bob });
    await send();
    assert.equal(read().delivery.status, 'failed');
    assert.equal(read().delivery.error, failure);
    assert.equal(state.published, false);
    if (failure === 'unauthorized') assert.deepEqual(state.calls, []);
  }
});

test('losing the discard response preserves the draft and prevents automatic sending', async () => {
  const { drafts, queue, api, read, send, state, retry } = device();
  const draft = queue();
  api.discardDraft = async () => {
    assert.throws(retry, /đang được xử lý/);
    throw new Error('offline');
  };
  await assert.rejects(drafts.discardLocalDraft(api, alice, draft), /offline/);
  assert.equal(read().delivery.status, 'paused');
  await send();
  assert.deepEqual(state.calls, []);
});
