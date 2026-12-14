import { useMutation, useQuery } from '@tanstack/react-query';

import { useCapsuleSession } from '@/presentation/auth';
import { useDiscovery } from '@/presentation/discovery-state';
import { NotificationSettings } from '@/presentation/notification-settings';
import { Action, Copy, Group, Loading, Page, Problem, Title } from '@/presentation/ui';

export default function Profile() {
  const { api, signOut } = useCapsuleSession();
  const { setPoint } = useDiscovery();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const logout = useMutation({ mutationFn: async () => {
    await signOut();
    setPoint(null);
  } });

  return <Page>
    <Title>Tài khoản</Title>
    {profile.isPending && <Loading />}
    {profile.data && <Group>
      <Copy>Tên người dùng</Copy>
      <Copy>@{profile.data.username}</Copy>
    </Group>}
    {profile.isError && <Action label="Tải lại hồ sơ" subtle onPress={() => void profile.refetch()} />}
    {profile.data && <NotificationSettings key={profile.data.id} owner={profile.data.id} />}
    <Action label="Đăng xuất" onPress={() => logout.mutate()} disabled={logout.isPending} />
    <Problem error={profile.error ?? logout.error} />
  </Page>;
}
