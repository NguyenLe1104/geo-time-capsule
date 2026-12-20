import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { z } from 'zod';

import { readDraft } from '@/data/drafts';
import { inviteUsernameSchema } from '@/domain/invitation';
import { emptyDraft } from '@/domain/local-draft';
import { useCapsuleSession } from '@/presentation/auth';
import { DraftEditor } from '@/presentation/draft-editor';
import { Action, Loading, Page, Problem } from '@/presentation/ui';

export default function Create() {
  const { api } = useCapsuleSession();
  const { draftId, replyTo } = useLocalSearchParams();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const id = z.uuid().safeParse(draftId);
  const recipient = inviteUsernameSchema.safeParse(replyTo);

  if (!profile.data) return <Page>
    {profile.isPending && <Loading />}
    <Problem error={profile.error} />
    {profile.isError && <Action label="Thử lại" onPress={() => void profile.refetch()} />}
  </Page>;
  if (draftId !== undefined && !id.success) return <MissingDraft />;
  if (!id.success && replyTo !== undefined && !recipient.success) return <Page>
    <Problem error={new Error('Tên người nhận của hộp đáp lại không hợp lệ.')} />
    <Action label="Quay lại" onPress={() => router.back()} />
  </Page>;
  const reply = !id.success && recipient.success ? recipient.data : undefined;
  return <OpenDraft key={profile.data.id + ':' + (id.success ? id.data : reply ? 'reply:' + reply : 'new')}
    owner={profile.data.id} username={profile.data.username} id={id.success ? id.data : undefined} replyTo={reply} />;
}

function OpenDraft({ owner, username, id, replyTo }: { owner: string; username: string; id?: string; replyTo?: string }) {
  const [initial] = useState(() => id ? readDraft(owner, id) : emptyDraft(Crypto.randomUUID(), Date.now(), replyTo));
  return initial ? <DraftEditor owner={owner} username={username} initial={initial} resumed={!!id} replyTo={replyTo} /> : <MissingDraft />;
}

function MissingDraft() {
  return <Page>
    <Problem error={new Error('Không tìm thấy bản nháp của tài khoản này.')} />
    <Action label="Về bản nháp" onPress={() => router.replace('/drafts')} />
  </Page>;
}
