import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import type { Friend, FriendAction } from '@/domain/community';
import { useCapsuleSession } from './auth';
import { resetVisibility } from './community-cache';
import { Stamp } from './journal';
import { avatarIcon } from './profile-editor';
import { Action, Caption, Group, Heading, Loading, Problem } from './ui';

export function FriendCard({ person }: { person: Friend }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const change = useMutation({
    mutationFn: (action: FriendAction) => api.friendAction(person.id, action),
    onSuccess: (_, action) => action === 'block'
      ? resetVisibility(client)
      : client.invalidateQueries({ queryKey: ['friends'] }),
  });
  const { username, status, avatar, display_name } = person;
  function confirm(action: 'block' | 'remove') {
    const label = action === 'block' ? 'Chặn' : 'Hủy kết bạn';
    const message = action === 'block'
      ? 'Các hộp của họ sẽ bị ẩn. Bạn có thể bỏ chặn trong Hồ sơ và cài đặt.'
      : 'Bạn có thể gửi lại lời mời kết bạn sau này.';
    Alert.alert(label + ' @' + username + '?', message, [
      { text: 'Quay lại', style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => change.mutate(action) },
    ]);
  }
  return <Group>
    {status !== 'friends' && <Stamp>{status === 'incoming' ? 'Đã mời bạn' : 'Chờ trả lời'}</Stamp>}
    <Heading>{avatar ? avatarIcon[avatar] + ' ' : ''}{display_name ?? '@' + username}</Heading>
    {display_name && <Caption>@{username}</Caption>}
    {status === 'incoming' && <>
      <Action label="Chấp nhận" disabled={change.isPending} onPress={() => change.mutate('accept')} />
      <Action label="Từ chối" subtle disabled={change.isPending} onPress={() => change.mutate('decline')} />
    </>}
    {status === 'outgoing' &&
      <Action label="Rút lời mời" subtle disabled={change.isPending} onPress={() => change.mutate('cancel')} />}
    {status === 'friends' && <>
      <Action label="Gửi hộp" disabled={change.isPending}
        onPress={() => router.push({ pathname: '/create', params: { replyTo: username } })} />
      <Action label="Hủy kết bạn" subtle disabled={change.isPending} onPress={() => confirm('remove')} />
    </>}
    <Action label="Chặn" subtle disabled={change.isPending} onPress={() => confirm('block')} />
    {change.isPending && <Loading />}
    <Problem error={change.error} />
  </Group>;
}
