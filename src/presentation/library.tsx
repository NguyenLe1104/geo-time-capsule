import { router } from 'expo-router';
import { useState } from 'react';

import type { LibraryFilters, LibraryItem } from '@/domain/community';
import { inboxLabels } from '@/domain/mailbox';
import { inviteUsernameSchema } from '@/domain/invitation';
import { useCapsuleSession } from './auth';
import { QueryStatus, UsernameField, useOffsetPage, usernameInput } from './community';
import { SentFeedback } from './feedback';
import { Stamp } from './journal';
import { PageControls } from './list-pages';
import { Action, Caption, Copy, Field, Group, Heading, Tabs } from './ui';

const statusLabel = { opened: 'Đã mở', due: 'Đã đến giờ', not_due: 'Chưa đến giờ' };
const statuses: LibraryFilters['status'][] = [undefined, 'opened', 'due', 'not_due'];

export function LibrarySearch({ filters, apply }: {
  filters: LibraryFilters; apply: (next: LibraryFilters) => void;
}) {
  const { folder } = filters;
  const [title, setTitle] = useState(filters.query ?? '');
  const [name, setName] = useState(filters.username ?? '');
  const [status, setStatus] = useState(filters.status);
  const [order, setOrder] = useState(filters.order);
  const longTitle = Array.from(title.trim()).length > 100;
  const invalidName = !!name.trim() && !inviteUsernameSchema.safeParse(usernameInput(name)).success;
  function reset() {
    setTitle('');
    setName('');
    setStatus(undefined);
    setOrder('newest');
    apply({ folder, order: 'newest' });
  }
  function search() {
    if (longTitle || invalidName) return;
    apply({ folder, query: title.trim() || undefined, username: usernameInput(name) || undefined, status, order });
  }
  return <Group>
    <Field accessibilityLabel="Tiêu đề hộp" placeholder="Từ khóa trong tiêu đề" value={title}
      onChangeText={setTitle} returnKeyType="search" onSubmitEditing={search} />
    {longTitle && <Caption>Từ khóa tối đa 100 ký tự.</Caption>}
    <UsernameField label={folder === 'inbox' ? 'Tên tài khoản người gửi' : 'Tên tài khoản người nhận'}
      value={name} onChange={setName} />
    <Caption>{invalidName ? 'Tên tài khoản không hợp lệ.' : folder === 'inbox'
      ? 'Nhập đúng tên tài khoản người gửi để tìm trong các hộp đã mở.'
      : 'Nhập đúng tên tài khoản hoặc để trống.'}</Caption>
    <Tabs labels={statuses.map(key => key ? statusLabel[key] : 'Tất cả')} selected={statuses.indexOf(status)}
      onSelect={index => setStatus(statuses[index])} />
    <Tabs labels={['Giờ mở giảm dần', 'Giờ mở tăng dần']} selected={order === 'newest' ? 0 : 1}
      onSelect={index => setOrder(index === 0 ? 'newest' : 'oldest')} />
    <Action label="Tìm hộp" onPress={search} disabled={longTitle || invalidName} />
    <Action label="Xóa bộ lọc" subtle onPress={reset} />
  </Group>;
}

function LibraryCard({ item, inbox }: { item: LibraryItem; inbox: boolean }) {
  let person = item.username ? 'Gửi @' + item.username : 'Công khai';
  if (inbox) {
    person = item.status !== 'opened' ? 'Mở hộp để xem người gửi.'
      : item.username ? 'Từ @' + item.username : 'Người gửi ẩn danh';
  }
  return <Group>
    <Stamp>{inbox ? inboxLabels[item.status].stamp : statusLabel[item.status]}</Stamp>
    <Heading>{item.title}</Heading>
    <Copy>{person}</Copy>
    <Caption>Giờ mở {new Date(item.unlock_at).toLocaleString('vi-VN')}</Caption>
    {inbox ? <Action label={inboxLabels[item.status].action} subtle
      onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: item.capsule_id } })} />
      : <SentFeedback id={item.capsule_id} />}
  </Group>;
}

export function LibraryResults({ filters }: { filters: LibraryFilters }) {
  const { api } = useCapsuleSession();
  const { page, query } = useOffsetPage([filters.folder, 'library', filters], offset => api.library(filters, offset));
  return <>
    <QueryStatus query={query} />
    {query.isSuccess && !query.isFetching && !query.data.items.length &&
      <Copy>{page.previous ? 'Trang này không còn hộp nào.' : 'Không tìm thấy hộp phù hợp. Thử đổi hoặc xóa bộ lọc.'}</Copy>}
    {query.data?.items.map(item =>
      <LibraryCard key={item.capsule_id} item={item} inbox={filters.folder === 'inbox'} />)}
    <PageControls {...page} />
  </>;
}
