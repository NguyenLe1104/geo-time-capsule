import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';
import { z } from 'zod';
import * as capsule from '../src/domain/capsule.ts';
import { highlight, waitingMail } from '../src/domain/journal.ts';
import { deliveryLabel, inboxLabels, noticeSummary } from '../src/domain/mailbox.ts';

// Run the screen callbacks against an in-memory device, without importing native modules.
function load(file, adapters) {
  const source = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { fileName: file, compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => adapters[name] ?? {});
  return exports;
}

const invitation = load('domain/invitation.ts', { zod: { z }, './capsule': capsule });
const drafts = load('domain/local-draft.ts', { zod: { z }, './capsule': capsule, './invitation': invitation });

function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return tree?.props ? [tree.props, ...nodes(tree.props.children)] : [];
}

function editor({ restored, replyTo, audio = {} } = {}) {
  const storage = { saved: restored, full: false };
  const initial = restored ?? drafts.emptyDraft(randomUUID(), Date.now(), replyTo);
  const slots = [];
  let index, back, operation, blur;
  const modules = {
    'react/jsx-runtime': jsx,
    react: {
      useRef(value) { return slots[index++] ??= { current: value }; },
      useState(value) {
        const slot = index++;
        if (!(slot in slots)) slots[slot] = typeof value === 'function' ? value() : value;
        return [slots[slot], next => { slots[slot] = next; }];
      },
      useCallback: fn => fn,
      useEffect: fn => fn(),
    },
    'expo-router': {
      useIsFocused: () => audio.focused ?? true,
      useFocusEffect(callback) { if (audio.track) blur = callback(); },
      usePreventRemove: (prevent, fn) => { back = prevent ? fn : undefined; },
    },
    '@tanstack/react-query': {
      useMutation: options => ({
        mutate() { operation = options.mutationFn().then(options.onSuccess); },
        isPending: false, reset() {},
      }),
    },
    'expo-audio': { useAudioPlayer: () => audio, useAudioPlayerStatus: () => ({}), setAudioModeAsync: audio.setup },
    'expo-crypto': { randomUUID },
    '@/data/draft-media': { useDraftRecorder: () => ({ isRecording: false }) },
    '@/data/drafts': {
      mediaURI: () => 'file:///test.m4a',
      readDraft: () => storage.saved, watchDrafts() {},
      saveDraft(owner, next) {
        assert.equal(owner, 'alice');
        if (storage.full) throw Error('full');
        storage.saved = next;
        return next;
      },
    },
    '@/domain/local-draft': drafts,
    './auth': { useCapsuleSession: () => ({ api: { recipient: async username => ({ username, id: randomUUID() }) } }) },
  };
  const { DraftEditor } = load('presentation/draft-editor.tsx', modules);
  function render() {
    index = 0;
    return nodes(DraftEditor({ owner: 'alice', username: 'alice', resumed: !!restored, initial, replyTo }));
  }
  const button = label => render().find(node => node.label === label);
  return {
    storage, render, button, blur: () => blur(), finished: () => operation,
    choose: choice => render().find(node => node.choose).choose(choice),
    name: value => render().find(node => node.onName).onName(value),
    fill: (field, value) => render().find(node => node.accessibilityLabel === field).onChangeText(value),
    tap(label) {
      const target = button(label);
      assert.ok(target && !target.disabled, label);
      target.onPress();
    },
    async review() { this.tap('Xem lại trước khi chôn'); await operation; },
    back() { render(); assert.ok(back); back({}); },
  };
}

test('a new draft has no public fallback and cannot skip the recipient or content', () => {
  const view = editor();
  assert.equal(view.render().find(node => node.choose).choice, undefined);
  assert.equal(view.button('Tiếp tục').disabled, true);
  assert.equal(view.storage.saved, undefined);
  view.choose('recipient');
  view.tap('Tiếp tục');
  assert.ok(view.render().some(node => node.error?.message.includes('tên người dùng')));
  view.name('@bob');
  view.tap('Tiếp tục');
  view.tap('Chọn nơi và giờ mở');
  assert.ok(view.render().some(node => node.error?.message.includes('tiêu đề')));
  assert.equal(view.button('Xem lại trước khi chôn'), undefined);
  assert.throws(() => drafts.draftDetails({
    ...drafts.emptyDraft(randomUUID(), Date.now()), title: 'A', message: 'B', latitude: '0', longitude: '0',
  }), /người nhận/);
});

test('review, change recipient, resume, and start over without carrying private text to the next box', async () => {
  const view = editor({ replyTo: 'bob' });
  assert.equal(view.render().find(node => node.choose).choice, 'recipient');
  view.tap('Tiếp tục');
  view.fill('Tiêu đề', 'A');
  view.fill('Lời nhắn', 'Secret');
  view.tap('Chọn nơi và giờ mở');
  view.tap('Nhập tọa độ');
  view.fill('Vĩ độ', '0');
  view.fill('Kinh độ', '0');
  await view.review();
  assert.ok(view.button('Xác nhận chôn riêng tư'));
  const original = view.storage.saved.id;
  view.tap('Sửa người nhận');
  view.choose('self');
  assert.equal(view.storage.saved.username, 'alice');
  view.tap('Tiếp tục');
  view.tap('Chọn nơi và giờ mở');
  await view.review();
  assert.ok(view.render().some(node => node.children?.includes?.('@alice')));
  view.back();
  assert.ok(view.button('Xem lại trước khi chôn'));
  assert.equal(view.storage.saved.id, original);
  const next = editor();
  next.choose('public');
  assert.equal(next.storage.saved.message, '');
  assert.notEqual(next.storage.saved.id, original);
});

test('existing public drafts retain their choice, invitations require their own final action', async () => {
  const restored = {
    ...drafts.emptyDraft(randomUUID(), Date.now()), title: 'A', message: 'B',
    latitude: '0', longitude: '0', audience: 'public',
  };
  const view = editor({ restored });
  assert.equal(view.render().find(node => node.choose).choice, 'public');
  view.tap('Tiếp tục');
  view.tap('Chọn nơi và giờ mở');
  await view.review();
  assert.ok(view.button('Xác nhận chôn công khai'));
  view.tap('Sửa người nhận');
  view.choose('invitation');
  view.tap('Tiếp tục');
  view.tap('Chọn nơi và giờ mở');
  await view.review();
  assert.ok(view.button('Tạo lời mời'));
  assert.equal(view.button('Xác nhận chôn công khai'), undefined);
});

test('autosave failure keeps the input visible and blocks progression until retry succeeds', () => {
  const view = editor();
  view.choose('self');
  view.tap('Tiếp tục');
  view.fill('Tiêu đề', 'A');
  view.storage.full = true;
  view.fill('Lời nhắn', 'B');
  assert.equal(view.storage.saved.message, '');
  assert.equal(view.render().find(node => node.accessibilityLabel === 'Lời nhắn').value, 'B');
  assert.equal(view.button('Chọn nơi và giờ mở').disabled, true);
  view.storage.full = false;
  view.tap('Thử lưu lại');
  assert.equal(view.storage.saved.message, 'B');
  view.tap('Chọn nơi và giờ mở');
  assert.ok(view.button('Xem lại trước khi chôn'));
});

test('late audio setup cannot play after leaving and a step change pauses the preview', async () => {
  const events = [];
  let ready;
  const audio = {
    track: true, setup: () => new Promise(resolve => { ready = resolve; }),
    pause: () => events.push('pause'), play: () => events.push('play'),
  };
  const restored = { ...drafts.emptyDraft(randomUUID(), Date.now(), 'bob'), audio: 'test.m4a' };
  const view = editor({ restored, audio });
  view.tap('Tiếp tục');
  view.tap('Nghe thử audio');
  view.blur();
  ready();
  await view.finished();
  assert.deepEqual(events, []);
  view.tap('Nghe thử audio');
  ready();
  await view.finished();
  view.tap('Sửa người nhận');
  assert.deepEqual(events, ['play', 'pause']);
});

test('covering the editor stops a playing preview and returning does not auto-resume', async () => {
  const events = [];
  const audio = {
    track: true, focused: true, setup: async () => {},
    pause: () => events.push('pause'), play: () => events.push('play'),
  };
  const restored = { ...drafts.emptyDraft(randomUUID(), Date.now(), 'bob'), audio: 'test.m4a' };
  const view = editor({ restored, audio });
  view.tap('Tiếp tục');
  view.tap('Nghe thử audio');
  await view.finished();
  assert.deepEqual(events, ['play']);
  view.blur();
  audio.focused = false;
  view.render();
  audio.focused = true;
  view.render();
  assert.deepEqual(events, ['play', 'pause']);
});

test('delivery state never treats a missing response or a paused retry as a sent box', () => {
  assert.equal(deliveryLabel({}), 'Đang soạn');
  assert.equal(deliveryLabel({ submission: {} }), 'Cần xác nhận lại');
  for (const [status, nextAt, expected] of [
    ['queued', 0, 'Đang chờ gửi'], ['queued', 50, 'Đang chờ gửi lại'],
    ['paused', 0, 'Đã tạm dừng'], ['failed', 0, 'Cần kiểm tra lại'],
  ]) assert.equal(deliveryLabel({ submission: {}, delivery: { status, nextAt } }), expected);
});

test('a notice page has a single summary and only an opened capsule offers rereading', () => {
  assert.equal(noticeSummary(0, 0, false), 'Chưa có thông báo.');
  assert.equal(noticeSummary(3, 0, true), 'Trang này không còn thông báo.');
  assert.equal(noticeSummary(0, 3, false), 'Bạn đã đọc hết thông báo');
  assert.equal(noticeSummary(1, 3, false), '1 thông báo chưa đọc');
  assert.match(inboxLabels.due.stamp, /xác nhận vị trí/);
  assert.equal(inboxLabels.not_due.action, 'Xem giờ hẹn');
  assert.equal(inboxLabels.opened.action, 'Đọc lại');
});

test('a claimed invitation goes home until published, then offers the inbox', () => {
  for (const published of [false, true]) {
    const destinations = [];
    const { default: Invite } = load('app/invite.tsx', {
      'react/jsx-runtime': jsx, react: { useState: value => [value, () => {}] },
      'expo-router': { router: { dismissTo: path => destinations.push(path) }, useLocalSearchParams: () => ({}) },
      '@tanstack/react-query': { useQueryClient: () => ({}), useMutation: () => ({ data: { published } }) },
      '@/domain/invitation': invitation, '@/presentation/auth': { useCapsuleSession: () => ({ api: {} }) },
    });
    const form = Invite();
    const actions = nodes(form.type(form.props)).filter(node => node.onPress);
    assert.deepEqual(actions.map(node => node.label), [published ? 'Vào Hộp đến' : 'Về trang chủ']);
    actions[0].onPress();
    assert.deepEqual(destinations, [published ? '/inbox' : '/']);
  }
});

test('home prioritizes the account’s pending send and offers a due box only after loading succeeds', () => {
  const slots = [];
  const destinations = [];
  let index, pending;
  const query = { isSuccess: true, data: { items: [{ status: 'due', title: 'A', capsule_id: 'due-id' }] } };
  const { HomeActions } = load('presentation/home-actions.tsx', {
    'react/jsx-runtime': jsx,
    react: {
      useCallback: fn => fn,
      useState(initial) {
        const i = index++;
        return [slots[i] ?? initial, value => { slots[i] = value; }];
      },
    },
    'expo-router': { router: { push: path => destinations.push(path) }, useFocusEffect: fn => fn() },
    '@tanstack/react-query': { useQuery: () => query },
    './auth': { useCapsuleSession: () => ({ api: {} }) },
    '@/domain/mailbox': { deliveryLabel, inboxLabels },
    '@/domain/journal': { waitingMail },
    '@/data/drafts': {
      listDrafts(owner) { assert.equal(owner, 'bob'); return pending ? [pending] : []; },
      watchDrafts(owner) { assert.equal(owner, 'bob'); },
    },
  });
  function actions() {
    let result;
    for (let i = 0; i < 2; i++) {
      index = 0;
      const tree = HomeActions({ owner: 'bob', focused: true });
      result = nodes([tree, tree.props.fallback]).filter(node => node.onPress);
    }
    return result;
  }
  pending = { id: 'draft-id', submission: {} };
  assert.deepEqual(actions().map(node => node.label), ['Xem lần gửi']);
  actions()[0].onPress();
  pending = undefined;
  actions().find(node => node.label === 'Xem cách mở').onPress();
  assert.deepEqual(destinations, [
    { pathname: '/create', params: { draftId: 'draft-id' } },
    { pathname: '/capsule/[id]', params: { id: 'due-id' } },
  ]);
  query.isFetching = true;
  assert.deepEqual(actions().map(node => node.label), ['Chôn hộp mới']);
  Object.assign(query, { isSuccess: false, isFetching: false, isError: true });
  assert.deepEqual(actions().map(node => node.label).sort(), ['Chôn hộp mới', 'Thử tải lại Hộp đến']);
});

test('inbox actions name their capsule without relying on screen reader hints', () => {
  const { MailRow } = load('presentation/memories.tsx', {
    'react/jsx-runtime': jsx,
    'react-native': { StyleSheet: { create: s => s } },
    './ui': { palette: {}, font: {} },
    '@/domain/mailbox': { inboxLabels },
  });
  for (const [status, { action }] of Object.entries(inboxLabels)) {
    const item = { title: 'Hẹn mùa thu', status, unlock_at: new Date().toISOString() };
    const row = nodes(MailRow({ item, label: action, onPress() {} }));
    assert.equal(row.find(node => node.accessibilityRole === 'header').children, item.title);
    assert.equal(row.find(node => node.onPress).accessibilityLabel, action + '. ' + item.title);
  }
});

test('home requests only the featured memory while focused and handles absent or failed photos', async () => {
  const entries = ['first', 'second', 'third'].map(capsule_id => ({
    capsule_id, title: capsule_id, unlocked_at: new Date().toISOString(),
  }));
  const requested = [];
  let failed = false;
  let cover;
  const latest = { isSuccess: true, isFetching: true, data: entries.slice(1) };
  const photo = { isSuccess: true, isFetchedAfterMount: true, data: null };
  const { HomeJournal } = load('presentation/memories.tsx', {
    'react/jsx-runtime': jsx,
    react: { useState: () => [failed, next => { failed = next; }] },
    'react-native': { StyleSheet: { create: s => s } },
    './ui': { palette: {}, font: {} },
    './auth': { useCapsuleSession: () => ({ api: {
      content: async id => { requested.push(id); return { photo_url: 'fixture-photo' }; },
    } }) },
    '@/domain/journal': { highlight },
    '@tanstack/react-query': { useQuery(options) {
      if (options.queryKey[1] === 'latest') return latest;
      cover = options;
      return photo;
    } },
  });
  function render(focused) {
    const [hero] = HomeJournal({ focused, fallback: null }).props.children;
    return hero ? nodes(hero.type(hero.props)).find(p => p.source) : undefined;
  }
  assert.equal(render(false), undefined);
  assert.equal(render(true), undefined);
  assert.equal(cover, undefined);
  Object.assign(latest, { isFetching: false, data: entries });
  assert.equal(render(true), undefined);
  assert.equal(cover.gcTime, 0);
  photo.data = await cover.queryFn();
  assert.deepEqual(requested, ['first']);
  photo.isFetchedAfterMount = false;
  assert.equal(render(true), undefined);
  photo.isFetchedAfterMount = true;
  const image = render(true);
  assert.equal(image.cachePolicy, 'none');
  assert.equal(image.source, 'fixture-photo');
  image.onError();
  assert.equal(render(true), undefined);
  assert.equal(render(false), undefined);
});

test('inbox offers the code first only on a confirmed empty first page, and retries failures', () => {
  let history = [];
  const calls = [];
  const query = { isFetching: true, isSuccess: false, data: { items: [] }, refetch: () => calls.push('retry') };
  const adapters = {
    'react/jsx-runtime': jsx,
    react: { useState: () => [history, next => { history = next; }] },
    '@tanstack/react-query': { useQuery: () => query },
  };
  const { default: Inbox } = load('app/(journal)/inbox.tsx', {
    ...adapters,
    'expo-router': { useIsFocused: () => true, router: { push: path => calls.push(path) } },
    '@/presentation/auth': { useCapsuleSession: () => ({ api: {} }) },
    '@/presentation/list-pages': load('presentation/list-pages.tsx', adapters),
    '@/domain/mailbox': { inboxLabels },
  });
  const page = () => nodes(Inbox());
  const hasText = text => page().some(node => node.children === text);
  const button = label => page().find(node => node.label === label);
  const empty = 'Bạn chưa nhận được hộp nào.';
  const invite = 'Nhận lời mời hoặc quét QR';
  assert.equal(hasText(empty), false);
  assert.equal(button('Cập nhật hộp đến').disabled, true);
  Object.assign(query, { isFetching: false, error: new Error('offline') });
  assert.equal(hasText(empty), false);
  button('Thử lại').onPress();
  Object.assign(query, { error: null, isSuccess: true });
  assert.equal(hasText(empty), true);
  assert.equal(page().find(node => node.onPress).label, invite);
  assert.equal(button('Tìm và lọc hộp đến'), undefined);
  button(invite).onPress();
  assert.deepEqual(calls, ['retry', '/invite']);
  history = ['second-page'];
  assert.equal(hasText(empty), false);
  assert.equal(hasText('Trang này không còn hộp nào.'), true);
  assert.equal(button(invite).subtle, true);
  button('Cập nhật từ đầu').onPress();
  assert.equal(hasText(empty), true);
});
