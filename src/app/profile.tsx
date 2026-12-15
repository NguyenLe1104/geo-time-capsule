import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Modal } from 'react-native';

import { requestAccountDeletion } from '@/data/account-deletion';
import { useCapsuleSession } from '@/presentation/auth';
import { useDiscovery } from '@/presentation/discovery-state';
import { NotificationSettings } from '@/presentation/notification-settings';
import { SupportLinks } from '@/presentation/support-links';
import { Action, Copy, Group, Loading, Page, Problem, Title } from '@/presentation/ui';

export default function Profile() {
  const { api, signOut } = useCapsuleSession();
  const { setPoint } = useDiscovery();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const logout = useMutation({ mutationFn: async () => {
    await signOut();
    setPoint(null);
  } });
  const deletion = useMutation({
    mutationFn: async (owner: string) => {
      const { cleared } = await requestAccountDeletion(api, owner);
      setPoint(null);
      const signedOut = await signOut().then(() => true, () => false);
      Alert.alert('Đã nhận yêu cầu xóa', cleared && signedOut
        ? 'Tài khoản đã bị khóa. Máy chủ đang xử lý yêu cầu xóa dữ liệu.'
        : 'Tài khoản đã bị khóa. Một số dữ liệu trên máy có thể còn sót lại. Hãy liên hệ hỗ trợ để được hướng dẫn.');
    },
  });
  function confirmDeletion() {
    const account = profile.data;
    if (!account) return;
    Alert.alert('Xóa tài khoản @' + account.username + '?',
      'Bạn sẽ mất quyền truy cập ngay. Máy chủ sẽ xóa các hộp bạn tạo, hộp riêng bạn nhận, cuộc hẹn chung và tệp liên quan. Bản nháp của bạn trên máy này cũng sẽ bị xóa. Bạn không thể hoàn tác.',
      [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Xóa vĩnh viễn', style: 'destructive', onPress: () => deletion.mutate(account.id) },
      ]);
  }

  return <Page>
    <Title>Tài khoản</Title>
    {profile.isPending && <Loading />}
    {profile.data && <Group>
      <Copy>Tên người dùng</Copy>
      <Copy>@{profile.data.username}</Copy>
    </Group>}
    {profile.isError && <Action label="Tải lại hồ sơ" subtle onPress={() => void profile.refetch()} />}
    {profile.data && <NotificationSettings key={profile.data.id} owner={profile.data.id} />}
    <Action label="Đăng xuất" onPress={() => logout.mutate()} disabled={logout.isPending || deletion.isPending} />
    <Problem error={profile.error ?? logout.error} />
    <SupportLinks />
    {profile.data && <Group>
      <Action label="Xóa tài khoản và dữ liệu" subtle disabled={logout.isPending || deletion.isPending} onPress={confirmDeletion} />
      <Problem error={deletion.error} />
    </Group>}
    {deletion.isPending && <Modal onRequestClose={() => undefined}>
      <Page><Loading /><Copy>Đang gửi yêu cầu xóa và đăng xuất…</Copy></Page>
    </Modal>}
  </Page>;
}
