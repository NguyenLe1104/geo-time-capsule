import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { useCapsuleSession } from '@/presentation/auth';
import { ExpandableList, QueryStatus, UsernameField, usernameInput } from '@/presentation/community';
import { FriendCard } from '@/presentation/friend-card';
import { Action, Caption, Copy, Group, Heading, Loading, Page, Problem, Tabs } from '@/presentation/ui';

export default function Friends() {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [tab, setTab] = useState(0);
  const list = useQuery({ queryKey: ['friends'], queryFn: api.friends, staleTime: 0, gcTime: 0 });
  const request = useMutation({
    mutationFn: (username: string) => api.requestFriend(username),
    onSuccess: () => {
      setName('');
      setTab(1);
      return client.invalidateQueries({ queryKey: ['friends'] });
    },
  });
  const contacts = list.data?.filter(person => person.status === 'friends');
  const incoming = list.data?.filter(person => person.status === 'incoming') ?? [];
  const outgoing = list.data?.filter(person => person.status === 'outgoing') ?? [];
  const people = tab === 0 ? contacts : [...incoming, ...outgoing];
  const username = usernameInput(name);
  return <Page>
    <Group>
      <Heading>Kết bạn</Heading>
      <UsernameField label="Tên tài khoản" value={name} disabled={request.isPending}
        onChange={value => { setName(value); request.reset(); }} />
      <Action label="Gửi lời mời kết bạn" disabled={!username || request.isPending}
        onPress={() => request.mutate(username)} />
      {request.isPending && <Loading />}
      {request.isSuccess && outgoing.some(person => person.username === request.variables) &&
        <Caption>Đã gửi lời mời đến @{request.variables}.</Caption>}
      {request.isSuccess && contacts?.some(person => person.username === request.variables) &&
        <Caption>Bạn và @{request.variables} đã là bạn bè.</Caption>}
      <Problem error={request.error} />
    </Group>
    <Tabs labels={['Bạn bè', incoming.length ? 'Lời mời (' + incoming.length + ')' : 'Lời mời']}
      selected={tab} onSelect={setTab} />
    <QueryStatus query={list} refresh="Cập nhật danh sách" />
    {list.data && people?.length === 0 && <Copy>{tab === 0 ? 'Danh sách bạn bè còn trống.' : 'Không có lời mời nào.'}</Copy>}
    {people && <ExpandableList key={tab} items={people} render={person => <FriendCard key={person.id} person={person} />} />}
    <Action label="Tài khoản đã chặn" subtle onPress={() => router.push('/blocks')} />
  </Page>;
}
