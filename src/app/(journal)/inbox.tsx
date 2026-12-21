import { router, useIsFocused } from 'expo-router';

import { inboxLabels } from '@/domain/mailbox';
import { useCapsuleSession } from '@/presentation/auth';
import { JournalLink, Spread } from '@/presentation/journal';
import { MailRow } from '@/presentation/memories';
import { PageControls, useListPage } from '@/presentation/list-pages';
import { Action, Caption, Copy, Heading, Loading, Page, Problem, Title } from '@/presentation/ui';

export default function Inbox() {
  const { api } = useCapsuleSession();
  const focused = useIsFocused();
  const { items, page, query, update } = useListPage('inbox', api.inboxPage, focused);
  const empty = query.isSuccess && !query.isFetching && items?.length === 0;
  const firstEmpty = empty && !page.previous;
  const otherFolders = <Spread>
      <JournalLink tile icon="sent" label="Hộp đã gửi" onPress={() => router.push('/sent-invitations')} />
      <JournalLink tile icon="drafts" label="Bản nháp" onPress={() => router.push('/drafts')} />
    </Spread>;
  const invite = <Action label="Nhận lời mời hoặc quét QR" subtle={!firstEmpty} onPress={() => router.push('/invite')} />;

  return <Page cover key={page.number}>
    <Title>Hộp thư</Title>
    {!firstEmpty && otherFolders}
    <Heading>Hộp đến</Heading>
    {query.isFetching && <Loading />}
    <Problem error={query.error} />
    {empty && <Copy>{page.previous ? 'Trang này không còn hộp nào.' : 'Bạn chưa nhận được hộp nào.'}</Copy>}
    {firstEmpty && invite}
    {firstEmpty && otherFolders}
    {!firstEmpty && <Action label="Tìm và lọc hộp đến" subtle onPress={() => router.push('/library')} />}
    {items?.map(item => <MailRow key={item.capsule_id} item={item} label={inboxLabels[item.status].action}
      onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: item.capsule_id } })} />)}
    <PageControls {...page} />
    <Action {...update('Cập nhật hộp đến')} subtle disabled={query.isFetching} />
    {!firstEmpty && invite}
    <Caption>Hộp trong chuỗi sẽ hiện theo thứ tự sau mỗi lần mở.</Caption>
  </Page>;
}
