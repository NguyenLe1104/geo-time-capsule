import { router } from 'expo-router';

import { useCapsuleSession } from '@/presentation/auth';
import { Stamp } from '@/presentation/journal';
import { PageControls, useListPage } from '@/presentation/list-pages';
import { Action, Caption, Copy, Group, Heading, Loading, Page, Problem } from '@/presentation/ui';

const statusLabels = {
  opened: 'Đã mở',
  due: 'Đã đến giờ',
  not_due: 'Chưa đến giờ',
};

export default function Inbox() {
  const { api } = useCapsuleSession();
  const { items, page, query, update } = useListPage('inbox', api.inboxPage);

  return <Page key={page.number}>
    <Heading>Hộp đã nhận</Heading>
    <Caption>Hộp trong chuỗi sẽ hiện theo thứ tự sau mỗi lần mở.</Caption>
    <Action label="Tìm và lọc hộp đến" onPress={() => router.push('/library')} />
    <Action {...update('Cập nhật hộp đến')} subtle disabled={query.isFetching} />
    {query.isFetching && <Loading />}
    <Problem error={query.error} />
    {items?.length === 0 && <Copy>{page.previous ? 'Trang này không còn hộp nào.' : 'Bạn chưa nhận được hộp nào.'}</Copy>}
    {items?.map((item) => <Group key={item.capsule_id}>
      <Stamp>{statusLabels[item.status]}</Stamp>
      <Heading>{item.title}</Heading>
      <Caption>{new Date(item.unlock_at).toLocaleString('vi-VN')}</Caption>
      <Action
        label="Xem hộp"
        subtle
        onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: item.capsule_id } })}
      />
    </Group>)}
    <PageControls {...page} />
    <Action label="Nhận lời mời hoặc quét QR" subtle onPress={() => router.push('/invite')} />
  </Page>;
}
