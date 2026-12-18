import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';

import { useCapsuleSession } from '@/presentation/auth';
import { ExpandableList, QueryStatus } from '@/presentation/community';
import { resetVisibility } from '@/presentation/community-cache';
import { Action, Caption, Copy, Group, Heading, Loading, Page, Problem } from '@/presentation/ui';

export default function Blocks() {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const blocks = useQuery({ queryKey: ['blocks'], queryFn: api.blocks, staleTime: 0 });
  const unblock = useMutation({
    mutationFn: (blockId: string) => api.unblock(blockId),
    onSuccess: () => resetVisibility(client),
  });
  return <Page>
    <Caption>Bỏ chặn cho phép người này liên hệ lại. Nếu muốn kết bạn, hai bạn cần gửi lời mời mới.</Caption>
    <QueryStatus query={blocks} refresh="Cập nhật danh sách" />
    {blocks.data?.length === 0 && <Copy>Bạn chưa chặn tài khoản nào.</Copy>}
    {blocks.data && <ExpandableList items={blocks.data} render={({ id, username, blocked_at }) => {
      const detail = blocked_at ? 'Đã chặn lúc ' + new Date(blocked_at).toLocaleString('vi-VN')
        : 'Mã lượt chặn · ' + id.slice(0, 8);
      return <Group key={id}>
        <Heading>{username ? '@' + username : 'Người gửi ẩn danh'}</Heading>
        <Caption>{detail}</Caption>
        <Action label="Bỏ chặn" subtle disabled={unblock.isPending} onPress={() =>
          Alert.alert(username ? 'Bỏ chặn @' + username + '?' : 'Bỏ chặn người gửi này?',
            detail + '\nCác hộp của họ có thể xuất hiện trở lại.', [
              { text: 'Hủy', style: 'cancel' },
              { text: 'Bỏ chặn', onPress: () => unblock.mutate(id) },
            ])} />
        {unblock.variables === id && <>
          {unblock.isPending && <Loading />}
          <Problem error={unblock.error} />
        </>}
      </Group>;
    }} />}
  </Page>;
}
