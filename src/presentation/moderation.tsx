import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';

import type { OperatorUser, Report } from '@/domain/community';
import { useCapsuleSession } from './auth';
import { ExpandableList, QueryStatus, UsernameField, usernameInput } from './community';
import { resetVisibility } from './community-cache';
import { Action, Caption, Copy, Group, Heading, Loading, Problem } from './ui';

const reason: Record<Report['reason'], string> = {
  abuse: 'Quấy rối hoặc xúc phạm', spam: 'Thư rác hoặc quảng cáo', other: 'Lý do khác',
};

function ReportCard({ item }: { item: Report }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const resolve = useMutation({
    mutationFn: (decision: 'remove' | 'dismiss') => api.resolveReport(item.id, decision),
    onSuccess: (_, decision) => {
      if (decision === 'remove') void resetVisibility(client);
      return client.invalidateQueries({ queryKey: ['reports'] });
    },
  });
  function confirm(decision: 'remove' | 'dismiss') {
    const remove = decision === 'remove';
    const label = remove ? 'Gỡ hộp' : 'Bác báo cáo';
    Alert.alert(label + '?', remove ? 'Hộp này sẽ bị ẩn với mọi người.' : 'Đóng báo cáo và giữ nguyên hộp.', [
      { text: 'Quay lại', style: 'cancel' },
      { text: label, style: remove ? 'destructive' : 'default', onPress: () => resolve.mutate(decision) },
    ]);
  }
  return <Group>
    <Heading>{reason[item.reason]}</Heading>
    <Caption>{new Date(item.created_at).toLocaleString('vi-VN')}</Caption>
    <Copy>Mã hộp · {item.capsule_id}</Copy>
    <Caption>Mã báo cáo · {item.id}</Caption>
    <Action label="Gỡ hộp" warm disabled={resolve.isPending} onPress={() => confirm('remove')} />
    <Action label="Bác báo cáo" subtle disabled={resolve.isPending} onPress={() => confirm('dismiss')} />
    {resolve.isPending && <Loading />}
    <Problem error={resolve.error} />
  </Group>;
}

export function ReportQueue() {
  const { api } = useCapsuleSession();
  const reports = useQuery({ queryKey: ['reports'], queryFn: api.reports, gcTime: 0, retry: false });
  return <>
    <Caption>Đối chiếu mã hộp và lý do trước khi xử lý. Nội dung hộp vẫn được giữ kín.</Caption>
    <QueryStatus query={reports} refresh="Cập nhật báo cáo" />
    {reports.isSuccess && (reports.data.length
      ? <ExpandableList items={reports.data} render={item => <ReportCard key={item.id} item={item} />} />
      : <Copy>Không có báo cáo chờ xử lý.</Copy>)}
  </>;
}

function UserCard({ user, owner }: { user: OperatorUser; owner: string }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const change = useMutation({
    mutationFn: () => api.restrictUser(user.id, !user.restricted),
    onSuccess: () => client.invalidateQueries({ queryKey: ['operator-users'] }),
  });
  const label = user.restricted ? 'Bỏ hạn chế' : 'Hạn chế gửi';
  function confirm() {
    const message = user.restricted ? 'Tài khoản này sẽ được gửi nội dung mới.'
      : 'Tài khoản này vẫn có thể đọc hộp, báo cáo và chặn người gửi.';
    Alert.alert(label + ' @' + user.username + '?', message, [
      { text: 'Quay lại', style: 'cancel' },
      { text: label, style: user.restricted ? 'default' : 'destructive', onPress: () => change.mutate() },
    ]);
  }
  return <Group>
    <Heading>@{user.username}</Heading>
    <Caption>{user.restricted ? 'Đang hạn chế gửi' : 'Không hạn chế'}</Caption>
    {owner !== user.id && <Action label={label} warm disabled={change.isPending} onPress={confirm} />}
    {change.isPending && <Loading />}
    <Problem error={change.error} />
  </Group>;
}

export function AccountRestrictions({ owner }: { owner: string }) {
  const { api } = useCapsuleSession();
  const [input, setInput] = useState('');
  const [username, setUsername] = useState('');
  const users = useQuery({
    queryKey: ['operator-users', username], queryFn: () => api.operatorUsers(username), gcTime: 0, retry: false,
  });
  function search(name: string) {
    if (name === username) void users.refetch();
    else setUsername(name);
  }
  return <>
    <UsernameField label="Tên tài khoản chính xác" value={input} onChange={setInput} />
    <Action label="Tìm tài khoản" disabled={!usernameInput(input) || users.isFetching}
      onPress={() => search(usernameInput(input))} />
    {username && <Action label="Xem danh sách đã hạn chế" subtle onPress={() => { setInput(''); search(''); }} />}
    <Heading>{username ? 'Kết quả cho @' + username : 'Đang hạn chế gửi'}</Heading>
    <QueryStatus query={users} refresh={username ? undefined : 'Cập nhật danh sách'} />
    {users.isSuccess && (users.data.length
      ? <ExpandableList key={username} items={users.data} render={user => <UserCard key={user.id} user={user} owner={owner} />} />
      : <Copy>{username ? 'Không tìm thấy tài khoản.' : 'Chưa có tài khoản bị hạn chế.'}</Copy>)}
  </>;
}
