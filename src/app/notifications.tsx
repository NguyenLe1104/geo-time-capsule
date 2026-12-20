import { noticeSummary } from '@/domain/mailbox';
import { useCapsuleSession } from '@/presentation/auth';
import { QueryStatus, useOffsetPage } from '@/presentation/community';
import { PageControls } from '@/presentation/list-pages';
import { NoticeCard, noticesKey } from '@/presentation/notice';
import { Action, Heading, Page } from '@/presentation/ui';

export default function Notifications() {
  const { api } = useCapsuleSession();
  const { page, query, restart } = useOffsetPage(noticesKey, api.notices);
  return <Page key={page.number}>
    {query.isSuccess && !query.isFetching && <Heading>{noticeSummary(query.data.unread, query.data.items.length, !!page.previous)}</Heading>}
    <QueryStatus query={query} refresh={page.previous ? undefined : 'Cập nhật'} />
    {page.previous && <Action label="Cập nhật từ đầu" subtle disabled={query.isFetching} onPress={restart} />}
    {query.data?.items.map(item => <NoticeCard key={item.capsule_id + item.kind} item={item} />)}
    <PageControls {...page} />
  </Page>;
}
