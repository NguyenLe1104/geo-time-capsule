import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { useCapsuleSession } from '@/presentation/auth';
import { Stamp } from '@/presentation/journal';
import { Action, Caption, Copy, Group, Heading, Loading, Page, Problem } from '@/presentation/ui';

const statusLabels = {
  opened: 'Đã mở',
  due: 'Đã đến giờ',
  not_due: 'Chưa đến giờ',
};

export default function Inbox() {
  const { api } = useCapsuleSession();
  const inbox = useQuery({ queryKey: ['inbox'], queryFn: api.inbox, refetchOnMount: 'always' });

  return <Page>
    <Heading>{inbox.data?.length ?? 0} hộp đã nhận</Heading>
    <Caption>Hộp trong chuỗi sẽ hiện theo thứ tự sau mỗi lần mở.</Caption>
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
      <Stamp>{statusLabels[item.status]}</Stamp>
      <Heading>{item.title}</Heading>
      <Caption>{new Date(item.unlock_at).toLocaleString('vi-VN')}</Caption>
      <Action
        label="Xem hộp"
        subtle
        onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: item.capsule_id } })}
      />
    </Group>)}
    <Action label="Nhận lời mời hoặc quét QR" subtle onPress={() => router.push('/invite')} />
  </Page>;
}
