import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text } from 'react-native';

import type { ReportReason } from '@/domain/safety';
import { useCapsuleSession } from './auth';
import { Action, Copy, Group, Loading, Problem } from './ui';

const reasons: { code: ReportReason; label: string }[] = [
  { code: 'spam', label: 'Thư rác hoặc quảng cáo' },
  { code: 'abuse', label: 'Quấy rối hoặc xúc phạm' },
  { code: 'other', label: 'Lý do khác' },
];

export function CapsuleSafety({ id, sender }: { id: string; sender?: string }) {
  const { api } = useCapsuleSession();
  const query = useQueryClient();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me, enabled: Boolean(sender) });
  const [choosing, setChoosing] = useState(false);
  const report = useMutation({
    onMutate: (): void => { if (block.isError) block.reset(); },
    mutationFn: (reason: ReportReason) => api.reportCapsule(id, reason),
  });
  const block = useMutation({
    onMutate: (): void => { if (report.isError) report.reset(); },
    mutationFn: () => api.blockSender(id),
    onSuccess: () => {
      // The sender may own other private and public boxes. Drop cached results before navigating.
      void query.resetQueries({ predicate: ({ queryKey }) =>
        ['content', 'opening', 'inbox', 'passport', 'nearby', 'meetups'].some((key) => queryKey[0] === key) });
      router.dismissTo('/');
      Alert.alert('Đã chặn người gửi', 'Các hộp của người gửi này đã được ẩn.');
    },
  });
  if (sender && profile.data?.username === sender) return null;
  const busy = report.isPending || block.isPending;
  return <Group>
    {report.isSuccess ? <Text accessibilityLiveRegion="polite">Đã gửi báo cáo để xem xét.</Text>
      : choosing ? <>
        <Copy>Chọn lý do để gửi báo cáo. Ứng dụng chỉ gửi mã hộp và lý do bạn chọn.</Copy>
        {reasons.map(({ code, label }) => <Action key={code} label={label} subtle disabled={busy}
          onPress={() => report.mutate(code)} />)}
        <Action label="Hủy báo cáo" subtle disabled={busy} onPress={() => { report.reset(); setChoosing(false); }} />
      </> : <Action label="Báo cáo hộp" subtle disabled={busy} onPress={() => setChoosing(true)} />}
    <Action label="Chặn người gửi" subtle disabled={busy} onPress={() =>
      Alert.alert('Chặn người gửi này?',
        'Các hộp của họ sẽ bị ẩn. Họ không thể gửi lời mời hoặc hẹn gặp bạn. Hiện bạn chưa thể bỏ chặn trong ứng dụng.',
        [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Chặn', style: 'destructive', onPress: () => block.mutate() },
        ])} />
    {busy && <Loading />}
    <Problem error={report.error ?? block.error} />
  </Group>;
}
