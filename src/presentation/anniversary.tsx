import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Linking } from 'react-native';

import { anniversaryEnabled, setAnniversary } from '@/data/anniversaries';
import { anniversaryTime, type MemoryKind } from '@/domain/anniversary';
import { useCapsuleSession } from './auth';
import { Action, Caption, Group, Heading, Problem } from './ui';

export function Anniversary({ kind, id, openedAt }: { kind: MemoryKind; id: string; openedAt: string }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const owner = profile.data?.id;
  const queryKey = ['anniversary', owner, kind, id];
  const enabled = useQuery({
    queryKey, queryFn: () => owner ? anniversaryEnabled(owner, kind, id) : false, enabled: !!owner, refetchOnMount: 'always',
  });
  const change = useMutation({
    mutationFn: async () => {
      if (!owner) throw new Error('Chưa xác định được tài khoản.');
      return setAnniversary(owner, kind, id, openedAt, !enabled.data);
    },
    onSuccess: (value) => client.setQueryData(queryKey, value),
  });
  const time = anniversaryTime(openedAt);
  return <Group>
    <Heading>Ngày kỷ niệm</Heading>
    <Caption>Nhắc hằng năm vào {time.day}/{time.month + 1} lúc {String(time.hour).padStart(2, '0')}:{String(time.minute).padStart(2, '0')}. Chỉ trên máy này, tự tắt khi đăng xuất.</Caption>
    <Action label={enabled.data ? 'Tắt nhắc kỷ niệm' : 'Bật nhắc kỷ niệm'} subtle
      disabled={!owner || enabled.isPending || change.isPending} onPress={() => change.mutate()} />
    <Problem error={enabled.error ?? change.error} />
    {change.isError && <Action label="Mở cài đặt thông báo" subtle onPress={() => void Linking.openSettings()} />}
  </Group>;
}
