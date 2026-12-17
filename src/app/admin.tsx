import { useState } from 'react';

import { QueryStatus, useCommunityProfile } from '@/presentation/community';
import { AccountRestrictions, ReportQueue } from '@/presentation/moderation';
import { Copy, Page, Tabs } from '@/presentation/ui';

export default function Admin() {
  const profile = useCommunityProfile();
  const [tab, setTab] = useState(0);
  // Recheck on entry, including direct links. No moderator queries before a fresh profile.
  if (!profile.isSuccess || !profile.isFetchedAfterMount || profile.isFetching) {
    return <Page><QueryStatus query={profile} /></Page>;
  }
  if (!profile.data.operator) return <Page><Copy>Tài khoản này không có quyền kiểm duyệt.</Copy></Page>;
  return <Page key={tab}>
    <Tabs labels={['Báo cáo', 'Tài khoản']} selected={tab} onSelect={setTab} />
    {tab === 0 ? <ReportQueue /> : <AccountRestrictions owner={profile.data.id} />}
  </Page>;
}
