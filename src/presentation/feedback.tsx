import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';

import { APIError } from '@/data/api';
import type { Feedback, Reaction } from '@/domain/community';
import { useCapsuleSession } from './auth';
import { ExpandableList, QueryStatus } from './community';
import { Action, Caption, Copy, Field, Group, Heading, Loading, Problem, Tabs } from './ui';

const reactions: Reaction[] = ['heart', 'smile', 'wow', 'thanks'];
const labels: Record<Reaction, string> = {
  heart: '❤️ Yêu thích', smile: '😊 Vui', wow: '😮 Bất ngờ', thanks: '🙏 Cảm ơn',
};

function unavailable(error: unknown) {
  return error instanceof APIError && error.code === 'not_found';
}

function retryFeedback(attempt: number, error: Error) {
  return attempt < 1 && !unavailable(error);
}

function Response({ item }: { item: Feedback }) {
  return <>
    <Copy>@{item.username} · {labels[item.reaction]}</Copy>
    {item.message ? <Copy>{item.message}</Copy> : null}
    <Caption>{new Date(item.updated_at).toLocaleString('vi-VN')}</Caption>
  </>;
}

function Responses({ id }: { id: string }) {
  const { api } = useCapsuleSession();
  const list = useQuery({
    queryKey: ['feedback', id, 'sent'], queryFn: () => api.feedback(id), staleTime: 0, gcTime: 0, retry: retryFeedback,
  });
  if (unavailable(list.error)) return <Caption>Hộp này không nhận phản hồi.</Caption>;
  return <>
    <QueryStatus query={list} />
    {list.isSuccess && list.isFetchedAfterMount && (list.data.length
      ? <ExpandableList items={list.data} render={item => <Response key={item.username} item={item} />} />
      : <Caption>Chưa có phản hồi nào.</Caption>)}
  </>;
}

// Fetch only on expansion, never once per card during a list render.
export function SentFeedback({ id }: { id: string }) {
  const [expanded, setExpanded] = useState(false);
  return <>
    <Action label={expanded ? 'Ẩn phản hồi' : 'Xem phản hồi'} subtle onPress={() => setExpanded(!expanded)} />
    {expanded && <Responses id={id} />}
  </>;
}

function FeedbackEditor({ id, saved }: { id: string; saved?: Feedback }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const [editing, setEditing] = useState(!saved);
  const [reaction, setReaction] = useState<Reaction>(saved?.reaction ?? 'heart');
  const [message, setMessage] = useState(saved?.message ?? '');
  const length = Array.from(message.trim()).length;
  const change = useMutation({
    mutationFn: (action: 'send' | 'remove') => action === 'remove'
      ? api.clearReaction(id) : api.react(id, reaction, message.trim()),
    onSuccess: () => client.invalidateQueries({ queryKey: ['feedback', id] }),
  });
  return <Group>
    <Heading>Phản hồi cho người gửi</Heading>
    {editing || !saved ? <>
      <Tabs labels={reactions.map(key => labels[key])} selected={reactions.indexOf(reaction)}
        onSelect={index => setReaction(reactions[index])} />
      <Field accessibilityLabel="Lời nhắn phản hồi" placeholder="Viết thêm vài lời (không bắt buộc)"
        value={message} onChangeText={setMessage} multiline editable={!change.isPending} />
      <Caption>{length}/500 ký tự · Chỉ bạn và người gửi xem được.</Caption>
      <Action label={saved ? 'Lưu thay đổi' : 'Gửi phản hồi'} disabled={change.isPending || length > 500}
        onPress={() => change.mutate('send', { onSuccess: () => setEditing(false) })} />
      {saved && <Action label="Hủy" subtle disabled={change.isPending} onPress={() => {
        setReaction(saved.reaction);
        setMessage(saved.message);
        change.reset();
        setEditing(false);
      }} />}
    </> : <>
      <Response item={saved} />
      <Action label="Sửa phản hồi" subtle disabled={change.isPending} onPress={() => { change.reset(); setEditing(true); }} />
      <Action label="Xóa phản hồi" subtle disabled={change.isPending} onPress={() =>
        Alert.alert('Xóa phản hồi?', 'Cảm xúc và lời nhắn sẽ được xóa.', [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Xóa', style: 'destructive', onPress: () => change.mutate('remove') },
        ])} />
    </>}
    {change.isPending && <Loading />}
    <Problem error={change.error} />
  </Group>;
}

export function RecipientFeedback({ id, sender }: { id: string; sender: string }) {
  const { api } = useCapsuleSession();
  const me = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const own = useQuery({
    queryKey: ['feedback', id, 'own'], queryFn: () => api.feedback(id), staleTime: 0, gcTime: 0,
    enabled: !!me.data && me.data.username !== sender, retry: retryFeedback,
  });
  if (!me.data) return <QueryStatus query={me} />;
  // Anonymous QR visits and other unavailable interactions have no editor.
  if (sender === me.data.username || unavailable(own.error)) return null;
  const saved = own.data?.find(item => item.username === me.data.username);
  return <>
    <QueryStatus query={own} />
    {own.isSuccess && own.isFetchedAfterMount && <FeedbackEditor key={saved?.updated_at ?? 'new'} id={id} saved={saved} />}
  </>;
}
