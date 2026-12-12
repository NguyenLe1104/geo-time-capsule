import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { useCapsuleSession } from '@/presentation/auth';
import { Action, Copy, Group, Loading, Page, Problem } from '@/presentation/ui';

const statusLabels = {
  opened: 'Đã mở',
  due: 'Đã đến giờ',
  not_due: 'Chưa đến giờ',
};

export default function Inbox() {
  const { api } = useCapsuleSession();
  const inbox = useQuery({ queryKey: ['inbox'], queryFn: api.inbox, refetchOnMount: 'always' });

  return <Page>
    <Action
      label={inbox.isError ? 'Thử lại' : 'Cập nhật hộp đến'}
      subtle
      disabled={inbox.isFetching}
      onPress={() => void inbox.refetch()}
    />
    {inbox.isFetching && <Loading />}
    <Problem error={inbox.error} />
    {inbox.isSuccess && inbox.data.length === 0 && <Copy>Bạn chưa nhận được hộp nào.</Copy>}
    {inbox.data?.map((item) => <Group key={item.capsule_id}>
      <Copy>{item.title}</Copy>
      <Copy>{statusLabels[item.status]} · {new Date(item.unlock_at).toLocaleString('vi-VN')}</Copy>
      <Action
        label="Xem hộp"
        subtle
        onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: item.capsule_id } })}
      />
    </Group>)}
  </Page>;
}
