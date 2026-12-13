import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { z } from 'zod';

import { readDraft } from '@/data/drafts';
import { emptyDraft } from '@/domain/local-draft';
import { useCapsuleSession } from '@/presentation/auth';
import { DraftEditor } from '@/presentation/draft-editor';
import { Action, Loading, Page, Problem } from '@/presentation/ui';

export default function Create() {
  const { api } = useCapsuleSession();
  const { draftId } = useLocalSearchParams();
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.me });
  const id = z.uuid().safeParse(draftId);

  if (!profile.data) return <Page>
    {profile.isPending && <Loading />}
    <Problem error={profile.error} />
    {profile.isError && <Action label="Thử lại" onPress={() => void profile.refetch()} />}
  </Page>;
  if (draftId !== undefined && !id.success) return <MissingDraft />;
  return <OpenDraft key={profile.data.id + ':' + (id.success ? id.data : 'new')}
    owner={profile.data.id} id={id.success ? id.data : undefined} />;
}

function OpenDraft({ owner, id }: { owner: string; id?: string }) {
  const [initial] = useState(() => id ? readDraft(owner, id) : emptyDraft(Crypto.randomUUID(), Date.now()));
  return initial ? <DraftEditor owner={owner} initial={initial} /> : <MissingDraft />;
}

function MissingDraft() {
  return <Page>
    <Problem error={new Error('Không tìm thấy bản nháp của tài khoản này.')} />
    <Action label="Về bản nháp" onPress={() => router.replace('/drafts')} />
  </Page>;
}
