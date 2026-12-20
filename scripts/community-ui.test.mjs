import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';
import * as mailbox from '../src/domain/mailbox.ts';
import { z } from 'zod';

// Exercise the production callbacks with isolated query, navigation and alert adapters.
function load(file, modules, component) {
  const source = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  const run = new Function('exports', 'require', outputText + (component ? '\nreturn ' + component : ''));
  return run(exports, name => {
    assert.ok(Object.hasOwn(modules, name), 'Missing adapter for ' + name);
    return modules[name];
  }) ?? exports;
}

const capsule = load('domain/capsule.ts', { zod: { z } });
const domain = load('domain/community.ts', {
  zod: { z }, './capsule': capsule, './safety': load('domain/safety.ts', { zod: { z } }),
});
const invitation = load('domain/invitation.ts', { zod: { z }, './capsule': capsule });

function propsOf(node) {
  if (Array.isArray(node)) return node.flatMap(propsOf);
  return node?.props ? [node.props, ...propsOf(node.props.children)] : [];
}

function view(file, component, props, api = {}, query = () => ({})) {
  const state = [];
  const events = [];
  let confirmation;
  let next;
  const client = {
    invalidateQueries: ({ queryKey }) => { events.push(['refresh', ...queryKey]); },
    resetQueries: () => { events.push(['reset']); },
  };
  const auth = { useCapsuleSession: () => ({ api }) };
  const modules = {
    react: {
      useState(value) {
        const index = next++;
        if (!(index in state)) state[index] = value;
        return [state[index], value => { state[index] = value; }];
      },
    },
    'react/jsx-runtime': jsx,
    'react-native': { Alert: { alert: (title, message, buttons) => {
      confirmation = { title, message, onPress: buttons.at(-1).onPress };
    } } },
    'expo-router': { router: {
      push: path => events.push(['push', path]), dismissTo: path => events.push(['back', path]),
    } },
    '@tanstack/react-query': {
      useQueryClient: () => client, useQuery: query,
      useMutation: options => ({
        isPending: false,
        async mutate(value, callbacks) {
          const result = await options.mutationFn(value);
          await options.onSuccess?.(result, value);
          callbacks?.onSuccess?.(result, value);
        },
        reset() {},
      }),
    },
    '@/domain/mailbox': mailbox,
    './auth': auth, '@/presentation/auth': auth, './ui': {}, '@/presentation/ui': {}, './journal': {},
    './profile-editor': { avatarIcon: {} }, './feedback': {}, './list-pages': {},
    '@/presentation/moderation': { ReportQueue: 'ReportQueue', AccountRestrictions: 'Restrictions' },
    '@/data/api': { APIError: Error }, '@/domain/community': domain, '@/domain/invitation': invitation,
    './community-cache': load('presentation/community-cache.tsx', {}),
  };
  modules['./community'] = modules['@/presentation/community'] = load('presentation/community.tsx', modules);
  modules['@/presentation/community-cache'] = modules['./community-cache'];
  const render = load((file.startsWith('app/') ? file : 'presentation/' + file) + '.tsx', modules, component);
  function nodes() {
    next = 0;
    return propsOf(render(props));
  }
  return {
    nodes, events, confirm: () => confirmation.onPress(), dialog: () => confirmation,
    button: label => nodes().find(item => item.label === label),
    input: label => nodes().find(item => item.accessibilityLabel === label),
    tabs: index => nodes().filter(item => item.labels)[index],
  };
}

test('profile validates Unicode length and only sends editable settings', async () => {
  let saved;
  const profile = {
    id: 'a', username: 'alice', operator: true, display_name: 'Alice', avatar: 'leaf',
    profile_visibility: 'friends', allow_requests: true,
  };
  const form = view('profile-editor', 'ProfileEditor', { profile }, { saveProfile: value => { saved = value; } });
  for (const invalid of ['   ', '🌿'.repeat(61)]) {
    form.input('Tên hiển thị').onChangeText(invalid);
    assert.equal(form.button('Lưu hồ sơ').disabled, true);
  }
  form.input('Tên hiển thị').onChangeText(' ' + '🌿'.repeat(60) + ' ');
  form.tabs(0).onSelect(1);
  form.tabs(1).onSelect(1);
  form.tabs(2).onSelect(1);
  assert.equal(form.button('Lưu hồ sơ').disabled, false);
  await form.button('Lưu hồ sơ').onPress();
  assert.deepEqual(saved, {
    display_name: '🌿'.repeat(60), avatar: 'sun', profile_visibility: 'private', allow_requests: false,
  });
});

test('friend controls follow relationship status and confirm a block before clearing cached content', async () => {
  const calls = [];
  const api = { friendAction: (...args) => calls.push(args) };
  const person = { id: 'b', username: 'bob', status: 'incoming' };
  const card = view('friend-card', 'FriendCard', { person }, api);
  assert.equal(card.button('Gửi hộp'), undefined);
  await card.button('Chấp nhận').onPress();
  person.status = 'outgoing';
  assert.equal(card.button('Chấp nhận'), undefined);
  await card.button('Rút lời mời').onPress();
  person.status = 'friends';
  card.button('Gửi hộp').onPress();
  assert.deepEqual(card.events.at(-1), ['push', { pathname: '/create', params: { replyTo: 'bob' } }]);
  card.button('Chặn').onPress();
  assert.deepEqual(calls, [['b', 'accept'], ['b', 'cancel']]);
  await card.confirm();
  assert.deepEqual(calls.at(-1), ['b', 'block']);
  assert.deepEqual(card.events.at(-1), ['reset']);
});

test('blocked users render in batches and only the confirmed target is unblocked', async () => {
  const calls = [];
  const data = Array.from({ length: 45 }, (_, i) => ({
    id: String(i), username: 'user' + i, blocked_at: '2026-10-07T19:45:00Z',
  }));
  const blocks = view('app/blocks', 'Blocks', {}, { unblock: id => calls.push(id) }, () => ({ data }));
  const list = blocks.nodes().find(node => node.items === data);
  const batch = view('community', 'ExpandableList', list);
  const actions = () => batch.nodes().filter(node => node.label === 'Bỏ chặn');
  assert.equal(actions().length, 20);
  batch.button('Xem thêm').onPress();
  assert.equal(actions().length, 40);
  actions().at(-1).onPress();
  assert.match(blocks.dialog().title, /@user39/);
  assert.deepEqual(calls, []);
  await blocks.confirm();
  assert.deepEqual(calls, ['39']);
  assert.deepEqual(blocks.events, [['reset']]);
});

test('anonymous blocks use a local date for identification and the selected block id for removal', async () => {
  const calls = [];
  const data = domain.blockSchema.array().parse([
    { id: '9ea5e11b-3c1d-43f1-829f-eb512aa3b350', username: '', blocked_at: '2026-10-07T19:45:00Z' },
    { id: '1e012344-55d4-447f-b575-ad64140e3685', username: '', blocked_at: '2026-10-09T12:34:00Z' },
  ]);
  const blocks = view('app/blocks', 'Blocks', {}, { unblock: id => calls.push(id) }, () => ({ data }));
  const list = blocks.nodes().find(node => node.items === data);
  const card = propsOf(list.render(data[1]));
  const labels = card.flatMap(node => node.children).filter(value => typeof value === 'string').join(' ');
  const when = new Date(data[1].blocked_at).toLocaleString('vi-VN');
  assert.match(labels, /Người gửi ẩn danh/);
  assert.ok(labels.includes(when));
  assert.doesNotMatch(labels, /@|1e012344/);
  card.find(node => node.label === 'Bỏ chặn').onPress();
  const { title, message } = blocks.dialog();
  assert.doesNotMatch(title + message, /@|1e012344/);
  assert.ok((title + message).includes(when));
  assert.deepEqual(calls, []);
  await blocks.confirm();
  assert.deepEqual(calls, [data[1].id]);
  const legacy = propsOf(list.render(domain.blockSchema.parse({ ...data[0], blocked_at: null })));
  const shortId = data[0].id.slice(0, 8);
  assert.ok(legacy.flatMap(node => node.children).some(label => typeof label === 'string' && label.includes(shortId)));
  legacy.find(node => node.label === 'Bỏ chặn').onPress();
  const dialog = blocks.dialog().title + blocks.dialog().message;
  assert.ok(dialog.includes(shortId));
  assert.doesNotMatch(dialog, /@|1970|Invalid Date/);
  await blocks.confirm();
  assert.deepEqual(calls, [data[1].id, data[0].id]);
});

test('notices mark the right kind on a shared capsule and never navigate on a failed read', async () => {
  const calls = [];
  const item = { capsule_id: 'c', kind: 'new', read: false };
  const card = view('notice', 'NoticeCard', { item }, { readNotice: (...args) => {
    calls.push(args);
    if (args[1] === 'due') throw new Error('offline');
  } });
  await card.button('Đánh dấu đã đọc').onPress();
  assert.deepEqual(card.events, [['refresh', 'inbox', 'notices']]);
  item.kind = 'due';
  await assert.rejects(card.button('Xem hộp').onPress(), /offline/);
  assert.deepEqual(calls, [['c', 'new'], ['c', 'due']]);
  assert.equal(card.events.length, 1);
  item.read = true;
  assert.equal(card.button('Đánh dấu đã đọc'), undefined);
  card.button('Xem hộp').onPress();
  assert.deepEqual(card.events.at(-1), ['push', { pathname: '/capsule/[id]', params: { id: 'c' } }]);
});

test('library uses exact normalized handles and preserves filters across server offsets and retries', () => {
  let filters = { folder: 'sent', order: 'newest' };
  const form = view('library', 'LibrarySearch', { filters, apply: next => { filters = next; } });
  form.input('Tiêu đề hộp').onChangeText('  Hạ  ');
  form.nodes().find(item => item.label === 'Tên tài khoản người nhận').onChange('@');
  assert.equal(form.button('Tìm hộp').disabled, true);
  form.nodes().find(item => item.label === 'Tên tài khoản người nhận').onChange(' @Alice ');
  form.tabs(0).onSelect(1);
  form.tabs(1).onSelect(1);
  form.button('Tìm hộp').onPress();
  assert.deepEqual(filters, { folder: 'sent', order: 'oldest', status: 'opened', username: 'alice', query: 'Hạ' });
  const offsets = [];
  const results = view('library', 'LibraryResults', { filters }, {
    library(input, offset) {
      assert.deepEqual(input, filters);
      offsets.push(offset);
      return { items: [], next_offset: offset ? null : 25 };
    },
  }, ({ queryKey, queryFn }) => {
    assert.deepEqual(queryKey.slice(0, 3), ['sent', 'library', filters]);
    return { data: queryFn(), refetch: queryFn };
  });
  results.nodes().find(node => node.next).next();
  const second = results.nodes();
  second.find(node => node.query).query.refetch();
  second.find(node => node.previous).previous();
  results.nodes();
  assert.deepEqual(offsets, [0, 25, 25, 0]);
  form.button('Xóa bộ lọc').onPress();
  assert.deepEqual(filters, { folder: 'sent', order: 'newest' });
});

test('unopened inbox cards hide sender identity and only sent cards can be labeled public', () => {
  const form = view('library', 'LibrarySearch', { filters: { folder: 'inbox', order: 'newest' } });
  assert.ok(form.nodes().some(item => typeof item.children === 'string' && item.children.includes('hộp đã mở')));
  const item = { title: 'Hẹn gặp', status: 'due', username: '', unlock_at: '2026-10-07T19:45:00Z' };
  const inbox = view('library', 'LibraryCard', { item, inbox: true });
  const labels = () => inbox.nodes().map(node => node.children);
  assert.ok(labels().includes('Mở hộp để xem người gửi.'));
  assert.ok(inbox.button('Xem cách mở'));
  assert.ok(!labels().includes('Công khai'));
  item.status = 'not_due';
  assert.ok(inbox.button('Xem giờ hẹn'));
  assert.ok(!labels().includes('Công khai'));
  const sent = view('library', 'LibraryCard', { item, inbox: false });
  assert.ok(sent.nodes().some(node => node.children === 'Công khai'));
  item.username = 'alice';
  assert.ok(!labels().includes('Từ @alice'));
  item.status = 'opened';
  assert.ok(inbox.button('Đọc lại'));
  assert.ok(labels().includes('Từ @alice'));
});

test('sent cards cannot open recipient content and senders have no reaction form on self-addressed capsules', () => {
  const card = view('library', 'LibraryCard', { item: { capsule_id: 'c' }, inbox: false });
  assert.equal(card.button('Xem hộp'), undefined);
  let enabled;
  const feedback = view('feedback', 'RecipientFeedback', { id: 'c', sender: 'alice' }, {}, options => {
    if (options.queryKey[0] === 'profile') return { data: { username: 'alice' } };
    enabled = options.enabled;
    return {};
  });
  assert.deepEqual(feedback.nodes(), []);
  assert.equal(enabled, false);
});

test('unavailable feedback hides the editor without retrying, even with an old cached response', () => {
  const missing = Object.assign(new Error('Unavailable'), { code: 'not_found' });
  const feedback = view('feedback', 'RecipientFeedback', { id: 'qr', sender: 'alice' }, {}, options => {
    if (options.queryKey[0] === 'profile') return { data: { username: 'bob' } };
    assert.equal(options.enabled, true);
    assert.equal(options.retry(0, missing), false);
    assert.equal(options.retry(0, new Error('offline')), true);
    return { data: [{ username: 'bob' }], error: missing };
  });
  assert.deepEqual(feedback.nodes(), []);
});

test('feedback handles optional text, code point limits and explicit removal', async () => {
  const calls = [];
  const api = { react: (...args) => calls.push(args), clearReaction: id => calls.push(['remove', id]) };
  const form = view('feedback', 'FeedbackEditor', { id: 'c' }, api);
  form.input('Lời nhắn phản hồi').onChangeText('🌿'.repeat(501));
  assert.equal(form.button('Gửi phản hồi').disabled, true);
  form.input('Lời nhắn phản hồi').onChangeText('🌿'.repeat(500));
  assert.equal(form.button('Gửi phản hồi').disabled, false);
  form.input('Lời nhắn phản hồi').onChangeText(' ');
  form.tabs(0).onSelect(3);
  await form.button('Gửi phản hồi').onPress();
  assert.deepEqual(calls, [['c', 'thanks', '']]);
  const saved = view('feedback', 'FeedbackEditor', { id: 'c', saved: { reaction: 'thanks' } }, api);
  saved.button('Xóa phản hồi').onPress();
  assert.equal(calls.length, 1);
  await saved.confirm();
  assert.deepEqual(calls.at(-1), ['remove', 'c']);
});

test('direct administrator routes wait for a fresh operator profile and reject stale or failed results', () => {
  const profile = { data: { operator: true, id: 'a' }, isSuccess: true, isFetchedAfterMount: false };
  const admin = view('app/admin', 'Admin', {}, {}, options => {
    assert.deepEqual(options.queryKey, ['community-profile']);
    return profile;
  });
  assert.equal(admin.tabs(0), undefined);
  profile.isFetchedAfterMount = true;
  profile.data.operator = false;
  assert.equal(admin.tabs(0), undefined);
  profile.data.operator = true;
  profile.isSuccess = false;
  assert.equal(admin.tabs(0), undefined);
  profile.isSuccess = true;
  assert.ok(admin.tabs(0));
});

test('moderation requires confirmation and hides restrictions for the current operator', async () => {
  const calls = [];
  const api = { resolveReport: (...args) => calls.push(args), restrictUser: (...args) => calls.push(args) };
  const card = view('moderation', 'ReportCard', { item: { id: 'r', capsule_id: 'c', reason: 'spam' } }, api);
  card.button('Gỡ hộp').onPress();
  assert.deepEqual(calls, []);
  await card.confirm();
  assert.deepEqual(calls, [['r', 'remove']]);
  const person = { owner: 'a', user: { id: 'a', username: 'alice', restricted: false } };
  const user = view('moderation', 'UserCard', person, api);
  assert.equal(user.button('Hạn chế gửi'), undefined);
  person.user = { id: 'b', username: 'bob', restricted: true };
  user.button('Bỏ hạn chế').onPress();
  assert.equal(calls.length, 1);
  await user.confirm();
  assert.deepEqual(calls.at(-1), ['b', false]);
});
