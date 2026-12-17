import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { profileInputSchema, type Avatar, type Profile, type ProfileInput } from '@/domain/community';
import { useCapsuleSession } from './auth';
import { Action, Caption, Copy, Field, Group, Heading, Loading, Problem, Tabs } from './ui';

const avatars: Avatar[] = ['leaf', 'sun', 'moon', 'star', 'heart', 'wave'];
export const avatarIcon: Record<Avatar, string> = {
  leaf: '🌿', sun: '☀️', moon: '🌙', star: '⭐', heart: '❤️', wave: '🌊',
};
const avatarName: Record<Avatar, string> = {
  leaf: 'Lá', sun: 'Nắng', moon: 'Trăng', star: 'Sao', heart: 'Tim', wave: 'Sóng',
};

export function ProfileEditor({ profile }: { profile: Profile }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const [name, setName] = useState(profile.display_name);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [visibility, setVisibility] = useState(profile.profile_visibility);
  const [requests, setRequests] = useState(profile.allow_requests);
  const input = profileInputSchema.safeParse({
    display_name: name, avatar, profile_visibility: visibility, allow_requests: requests,
  });
  const save = useMutation({
    mutationFn: (value: ProfileInput) => api.saveProfile(value),
    onSuccess: () => client.invalidateQueries({ queryKey: ['community-profile'] }),
  });
  return <>
    <Group>
      <Heading>{avatarIcon[avatar]} @{profile.username}</Heading>
      <Copy>Tên hiển thị</Copy>
      <Field accessibilityLabel="Tên hiển thị" value={name} onChangeText={setName} editable={!save.isPending} />
      {!input.success && <Caption>Nhập tên từ 1 đến 60 ký tự.</Caption>}
      <Copy>Ảnh đại diện</Copy>
      <Tabs labels={avatars.map(key => avatarIcon[key] + ' ' + avatarName[key])}
        selected={avatars.indexOf(avatar)} onSelect={index => setAvatar(avatars[index])} />
    </Group>
    <Group>
      <Heading>Quyền riêng tư</Heading>
      <Copy>Ai có thể xem tên hiển thị và ảnh đại diện?</Copy>
      <Tabs labels={['Bạn bè', 'Chỉ mình tôi']} selected={visibility === 'friends' ? 0 : 1}
        onSelect={index => setVisibility(index === 0 ? 'friends' : 'private')} />
      <Caption>Mọi người vẫn dùng @{profile.username} để gửi hộp cho bạn.</Caption>
      <Copy>Nhận lời mời kết bạn</Copy>
      <Tabs labels={['Cho phép', 'Tắt']} selected={requests ? 0 : 1} onSelect={index => setRequests(index === 0)} />
    </Group>
    <Action label="Lưu hồ sơ" disabled={!input.success || save.isPending} onPress={() => {
      if (input.success) save.mutate(input.data, { onSuccess: () => router.dismissTo('/profile') });
    }} />
    {save.isPending && <Loading />}
    <Problem error={save.error} />
  </>;
}
