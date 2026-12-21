import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { APIError } from '@/data/api';
import { clearPendingInvite, rememberInvite } from '@/data/invitations';
import { parseInviteCode } from '@/domain/invitation';
import { useCapsuleSession } from '@/presentation/auth';
import { Envelope } from '@/presentation/journal';
import { InviteScanner } from '@/presentation/invite-scanner';
import { Action, Copy, Field, Loading, Page, Problem, Title } from '@/presentation/ui';

export default function InviteRoute() {
  const { code } = useLocalSearchParams();
  const initialCode = parseInviteCode(code) ?? '';
  return <InviteForm key={initialCode} initialCode={initialCode} />;
}

function InviteForm({ initialCode }: { initialCode: string }) {
  const { api } = useCapsuleSession();
  const query = useQueryClient();
  const [input, setInput] = useState(initialCode);
  const claim = useMutation({
    mutationFn: async () => {
      const code = parseInviteCode(input);
      if (!code) throw new Error('Hãy dán mã hoặc link lời mời đầy đủ.');
      await rememberInvite(code);
      const receipt = await api.claimInvitation(code);
      await clearPendingInvite(code).catch(() => undefined);
      return receipt;
    },
    onSuccess: () => void query.invalidateQueries({ queryKey: ['inbox'] }),
  });

  return <Page>
    <Envelope opened={!!claim.data} />
    {claim.data ? <>
      {claim.data.published ? <>
        <Title>Đã nhận hộp</Title>
        <Copy>Hộp đã có trong Hộp đến của bạn.</Copy>
        <Action label="Vào Hộp đến" onPress={() => router.dismissTo('/inbox')} />
      </> : <>
        <Title>Đã nhận lời mời</Title>
        <Copy>Người gửi cần xác nhận tài khoản của bạn và chôn hộp. Bạn chưa cần đi tìm. Hộp sẽ hiện trong Hộp đến khi sẵn sàng.</Copy>
        <Action label="Về trang chủ" onPress={() => router.dismissTo('/')} />
      </>}
    </> : <>
      {!claim.isPending && <InviteScanner onRead={(value) => { claim.reset(); setInput(value); }} />}
      <Field accessibilityLabel="Mã hoặc link lời mời" placeholder="Dán mã hoặc link lời mời"
        autoCapitalize="none" autoCorrect={false} value={input} onChangeText={setInput} editable={!claim.isPending} />
      <Action label="Nhận lời mời" onPress={() => claim.mutate()} disabled={!input.trim() || claim.isPending} />
      {claim.isPending && <Loading />}
      {claim.error instanceof APIError && claim.error.code === 'not_found' && <>
        <Copy>Kiểm tra mã và tài khoản đang dùng để nhận lời mời.</Copy>
        <Action label="Đổi tài khoản" subtle onPress={() => router.push('/profile')} />
      </>}
      <Problem error={claim.error} />
    </>}
  </Page>;
}
