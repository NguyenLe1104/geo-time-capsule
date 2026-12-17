import { QueryStatus, useCommunityProfile } from '@/presentation/community';
import { ProfileEditor } from '@/presentation/profile-editor';
import { Copy, Page } from '@/presentation/ui';

export default function EditProfile() {
  const profile = useCommunityProfile();
  return <Page>
    <QueryStatus query={profile} />
    {profile.isSuccess && profile.isFetchedAfterMount && (profile.data.restricted
      ? <Copy>Tài khoản đang bị hạn chế chỉnh sửa hồ sơ.</Copy>
      : <ProfileEditor key={profile.data.id} profile={profile.data} />)}
  </Page>;
}
