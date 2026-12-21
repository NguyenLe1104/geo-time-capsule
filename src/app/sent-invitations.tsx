import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { discardLocalDraft, readDraft } from '@/data/drafts';
import { clearSentInvite, renewSentInvite, shareSentInvite } from '@/data/invitations';
import type { Invitation } from '@/domain/invitation';
import { useCapsuleSession } from '@/presentation/auth';
import { capsuleReviewText } from '@/presentation/draft-editor';
import { SentFeedback } from '@/presentation/feedback';
import { Stamp } from '@/presentation/journal';
import { PageControls, useListPage } from '@/presentation/list-pages';
import { Action, Copy, Group, Heading, Loading, Page, Problem, Tabs } from '@/presentation/ui';

const statusLabels = {
  pending: 'Chờ nhận',
  claimed: 'Đã nhận',
  expired: 'Hết hạn',
  revoked: 'Đã thu hồi',
};

type InviteAction = 'share' | 'renew' | 'revoke' | 'publish' | 'discard';

function InvitationCard({ item, owner }: { item: Invitation; owner?: string }) {
  const { api } = useCapsuleSession();
  const query = useQueryClient();
  const action = useMutation({
    mutationFn: async (kind: InviteAction) => {
      const id = item.capsule_id;
      switch (kind) {
        case 'share':
          await shareSentInvite(id);
          return;
        case 'renew':
          await renewSentInvite(id, (code) => api.renewInvitation(id, code));
          return;
        case 'revoke':
          await api.revokeInvitation(id);
          break;
        case 'publish':
          if (!item.claimant) throw new Error('Hãy cập nhật để xem tài khoản nhận.');
          await api.publishInvitation(id, item.claimant.id);
          break;
        case 'discard': {
          if (!owner) throw new Error('Hãy tải lại hồ sơ trước khi bỏ bản nháp.');
          const local = readDraft(owner, id);
          if (local) await discardLocalDraft(api, owner, local);
          else await api.discardDraft(id);
          break;
        }
      }
      await clearSentInvite(id).catch(() => undefined);
    },
    onSettled: (_, __, kind) => {
      if (kind !== 'share') void query.invalidateQueries({ queryKey: ['invitations'] });
      if (kind === 'publish') {
        void query.invalidateQueries({ queryKey: ['nearby'] });
        void query.invalidateQueries({ queryKey: ['sent'] });
      }
    },
  });

  return <Group>
    <Heading>{item.title}</Heading>
    <Copy>{statusLabels[item.status]}</Copy>
    <Copy>Giờ mở {new Date(item.unlock_at).toLocaleString('vi-VN')}</Copy>
    {item.status === 'pending' && <Copy>Hạn nhận {new Date(item.expires_at).toLocaleString('vi-VN')}</Copy>}
    {item.expected_username && <Copy>Dành cho @{item.expected_username}</Copy>}
    {item.status === 'pending' && <Action label="Chia sẻ lời mời" disabled={action.isPending} onPress={() => action.mutate('share')} />}
    {item.claimant && <>
      <Copy>@{item.claimant.username} đã nhận lời mời.</Copy>
      <Action label="Xem lại trước khi chôn" disabled={action.isPending} onPress={() => {
        Alert.alert(item.title, `Riêng tư · @${item.claimant?.username}\n${capsuleReviewText(item)}`, [
          { text: 'Quay lại', style: 'cancel' },
          { text: 'Xác nhận chôn', onPress: () => action.mutate('publish') },
        ]);
      }} />
    </>}
    {item.status !== 'claimed' && <Action label="Tạo mã mới" subtle disabled={action.isPending} onPress={() => action.mutate('renew')} />}
    {(item.status === 'pending' || item.status === 'claimed') &&
      <Action label={item.status === 'claimed' ? 'Từ chối người nhận và thu hồi' : 'Thu hồi lời mời'} subtle
        disabled={action.isPending} onPress={() => action.mutate('revoke')} />}
    <Action label="Bỏ bản nháp" subtle disabled={!owner || action.isPending} onPress={() =>
      Alert.alert('Bỏ bản nháp?', 'Mã lời mời của hộp này sẽ hết hiệu lực.', [
        { text: 'Giữ lại', style: 'cancel' },
        { text: 'Bỏ bản nháp', style: 'destructive', onPress: () => action.mutate('discard') },
      ])} />
    {action.isPending && <Loading />}
    <Problem error={action.error} />
  </Group>;
}

export default function SentInvitations() {
  const { api } = useCapsuleSession();
  const { view } = useLocalSearchParams();
  const [tab, setTab] = useState<'sent' | 'invites'>(view === 'invites' ? 'invites' : 'sent');
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me, enabled: tab === 'invites' });
  const invitations = useListPage('invitations', api.invitationsPage, tab === 'invites');
  const sent = useListPage('sent', api.sentPage, tab === 'sent');
  const current = tab === 'sent' ? sent : invitations;
  const loading = current.query.isFetching || (tab === 'invites' && profile.isFetching);
  const error = current.query.error ?? (tab === 'invites' ? profile.error : null);
  const update = current.update('Cập nhật', error);
  return <Page key={tab + current.page.number}>
    <Action label={update.label} subtle disabled={loading} onPress={() => {
      update.onPress();
      if (tab === 'invites') void profile.refetch();
    }} />
    <Action label="Bản nháp trên thiết bị" subtle onPress={() => router.push('/drafts')} />
    <Action label="Hành trình và mã QR" subtle onPress={() => router.push('/journeys')} />
    <Tabs labels={['Hộp đã chôn', 'Lời mời']} selected={tab === 'sent' ? 0 : 1} onSelect={(i) => setTab(i === 0 ? 'sent' : 'invites')} />
    {loading && <Loading />}
    <Problem error={error} />
    {current.items?.length === 0 && <Copy>{current.page.previous ? 'Trang này không còn mục nào.' :
      tab === 'sent' ? 'Bạn chưa chôn hộp nào.' : 'Bạn chưa có bản nháp nào gửi qua lời mời.'}</Copy>}
    {tab === 'sent' ? <>
      <Action label="Tìm và lọc hộp đã gửi" onPress={() => router.push({ pathname: '/library', params: { folder: 'sent' } })} />
      {sent.items?.map((item) => <Group key={item.capsule_id}>
        <Heading>{item.title}</Heading>
        <Copy>{item.visibility === 'private' ? 'Riêng tư' + (item.recipient_username ? ' · @' + item.recipient_username : '') : 'Công khai'}</Copy>
        <Copy>Giờ mở {new Date(item.unlock_at).toLocaleString('vi-VN')}</Copy>
        {item.invitation_status === 'claimed' && <Stamp>Đã nhận lời mời</Stamp>}
        <SentFeedback id={item.capsule_id} />
      </Group>)}
    </> : <>
      {invitations.items?.map((item) => <InvitationCard key={item.capsule_id} item={item} owner={profile.data?.id} />)}
    </>}
    <PageControls {...current.page} />
  </Page>;
}
