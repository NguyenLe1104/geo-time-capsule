import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { discardLocalDraft, listDrafts, watchDrafts } from '@/data/drafts';
import type { LocalDraft } from '@/domain/local-draft';
import { deliveryLabel } from '@/domain/mailbox';
import { Stamp } from '@/presentation/journal';
import { useCapsuleSession } from '@/presentation/auth';
import { DeliveryControls } from '@/presentation/outbox';
import { Action, Copy, Group, Heading, Loading, Page, Problem } from '@/presentation/ui';

export default function Drafts() {
  const { api } = useCapsuleSession();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  if (!profile.data) return <Page>
    {profile.isPending && <Loading />}
    <Problem error={profile.error} />
    {profile.isError && <Action label="Thử lại" onPress={() => void profile.refetch()} />}
  </Page>;
  return <DraftsForAccount key={profile.data.id} owner={profile.data.id} />;
}

function DraftsForAccount({ owner }: { owner: string }) {
  const { api } = useCapsuleSession();
  const [drafts, setDrafts] = useState(() => listDrafts(owner));
  useFocusEffect(useCallback(() => {
    const refresh = () => setDrafts(listDrafts(owner));
    refresh();
    return watchDrafts(owner, refresh);
  }, [owner]));
  const discard = useMutation({
    mutationFn: (draft: LocalDraft) => discardLocalDraft(api, owner, draft),
  });

  return <Page>
    <Action label="Tạo hộp mới" onPress={() => router.push('/create')} />
    {drafts.length === 0 && <Copy>Bạn chưa có bản nháp trên thiết bị này.</Copy>}
    {drafts.map((draft) => <Group key={draft.id}>
      <Stamp>{deliveryLabel(draft)}</Stamp>
      <Heading>{draft.title.trim() || 'Bản nháp chưa đặt tên'}</Heading>
      <Copy>{new Date(draft.updatedAt).toLocaleString('vi-VN')}</Copy>
      {(draft.photo || draft.audio) && <Copy>
        {[draft.photo && 'Có ảnh', draft.audio && 'Có audio'].filter(Boolean).join(' · ')}
      </Copy>}
      {draft.delivery && <DeliveryControls owner={owner} draft={draft} />}
      <Action label={draft.submission ? 'Xem lần gửi' : 'Tiếp tục chỉnh sửa'} subtle
        disabled={discard.isPending} onPress={() => router.push({ pathname: '/create', params: { draftId: draft.id } })} />
      <Action label="Bỏ bản nháp" subtle disabled={discard.isPending || draft.delivery?.status === 'queued'} onPress={() =>
        Alert.alert('Bỏ bản nháp?', 'Thao tác này xóa bản nháp và các tệp đã lưu trên thiết bị.', [
          { text: 'Giữ lại', style: 'cancel' },
          { text: 'Bỏ bản nháp', style: 'destructive', onPress: () => discard.mutate(draft) },
        ])} />
    </Group>)}
    {discard.isPending && <Loading />}
    <Problem error={discard.error} />
  </Page>;
}
