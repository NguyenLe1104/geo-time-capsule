import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert, Modal } from 'react-native';

import { requestAccountDeletion } from '@/data/account-deletion';
import { useCapsuleSession } from '@/presentation/auth';
import { QueryStatus, useCommunityProfile } from '@/presentation/community';
import { JournalLink, Spread, Stamp } from '@/presentation/journal';
import { NotificationSettings } from '@/presentation/notification-settings';
import { avatarIcon } from '@/presentation/profile-editor';
import { SupportLinks } from '@/presentation/support-links';
import { Action, Copy, Group, Loading, Page, Problem, Title } from '@/presentation/ui';

export default function Profile() {
  const { api, signOut } = useCapsuleSession();
  const profile = useCommunityProfile();
  // Keep safety and deletion controls available if the editable profile fails to load.
  const identity = useQuery({ queryKey: ['profile'], queryFn: api.me, enabled: profile.isError && !profile.data });
  const account = profile.data ?? identity.data;
  const logout = useMutation({ mutationFn: signOut });
  const deletion = useMutation({
    mutationFn: async (owner: string) => {
      const { cleared } = await requestAccountDeletion(api, owner);
      const signedOut = await signOut().then(() => true, () => false);
      Alert.alert('Đã nhận yêu cầu xóa', cleared && signedOut
        ? 'Tài khoản đã bị khóa. Máy chủ đang xử lý yêu cầu xóa dữ liệu.'
        : 'Tài khoản đã bị khóa. Một số dữ liệu trên máy có thể còn sót lại. Hãy liên hệ hỗ trợ để được hướng dẫn.');
    },
  });
  function confirmDeletion() {
    if (!account) return;
    Alert.alert('Xóa tài khoản @' + account.username + '?',
      'Bạn sẽ mất quyền truy cập ngay. Máy chủ sẽ xóa các hộp bạn tạo, hộp riêng bạn nhận, cuộc hẹn chung và tệp liên quan. Bản nháp của bạn trên máy này cũng sẽ bị xóa. Bạn không thể hoàn tác.',
      [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Xóa vĩnh viễn', style: 'destructive', onPress: () => deletion.mutate(account.id) },
      ]);
  }

  return <Page>
    <Stamp>Tài khoản</Stamp>
    <QueryStatus query={profile} />
    {profile.data && <Title>{avatarIcon[profile.data.avatar]} {profile.data.display_name}</Title>}
    {account && <Copy>@{account.username}</Copy>}
    {profile.data && <>
      {profile.data.restricted && <Copy>Tài khoản đang bị hạn chế gửi nội dung mới. Bạn vẫn có thể đọc hộp, báo cáo và chặn người gửi.</Copy>}
      {!profile.data.restricted && <JournalLink icon="user" label="Chỉnh sửa hồ sơ"
        detail="Tên, ảnh đại diện và quyền riêng tư" onPress={() => router.push('/edit-profile')} />}
      {!profile.error && profile.data.operator && <JournalLink icon="book" label="Kiểm duyệt"
        detail="Báo cáo và hạn chế tài khoản" onPress={() => router.push('/admin')} />}
    </>}
    <Spread>
      <JournalLink tile icon="user" label="Bạn bè" onPress={() => router.push('/friends')} />
      <JournalLink tile icon="user" warm label="Đã chặn" onPress={() => router.push('/blocks')} />
    </Spread>
    <JournalLink icon="inbox" label="Thông báo" onPress={() => router.push('/notifications')} />
    {account && <NotificationSettings key={account.id} owner={account.id} />}
    <Action label="Đăng xuất" onPress={() => logout.mutate()} disabled={logout.isPending || deletion.isPending} />
    <Problem error={logout.error} />
    <SupportLinks />
    {account && <Group>
      <Action label="Xóa tài khoản và dữ liệu" destructive disabled={logout.isPending || deletion.isPending} onPress={confirmDeletion} />
    </Group>}
    <Problem error={deletion.error} />
    {deletion.isPending && <Modal onRequestClose={() => undefined}>
      <Page><Loading /><Copy>Đang gửi yêu cầu xóa và đăng xuất…</Copy></Page>
    </Modal>}
  </Page>;
}
