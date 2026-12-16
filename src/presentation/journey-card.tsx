import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, View, useWindowDimensions } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { forgetVenues, shareVenue, venueLink } from '@/data/venue-codes';
import type { JourneySummary } from '@/domain/journey';
import type { ListPage } from '@/domain/pagination';
import { useCapsuleSession } from './auth';
import { Stamp } from './journal';
import { Action, Caption, Copy, Group, Heading, Problem } from './ui';

export const journeyNames = { group: 'Hộp nhóm', trail: 'Chuỗi điểm', venue: 'Mã QR' };

export function JourneyCard({ item, owner, updatedAt }: { item: JourneySummary; owner: string; updatedAt: number }) {
  const { api } = useCapsuleSession();
  const client = useQueryClient();
  const { width } = useWindowDimensions();
  const [qr, setQR] = useState<string>();
  const action = useMutation({
    mutationFn: async (task: 'display' | 'share' | 'revoke') => {
      if (task === 'display') { setQR(await venueLink(owner, item.id)); return; }
      if (task === 'share') return shareVenue(owner, item.id);
      await api.revokeJourney(item.id);
      setQR(undefined);
      await client.cancelQueries({ queryKey: ['journeys'] });
      client.setQueriesData<ListPage<JourneySummary>>({ queryKey: ['journeys'] }, (page) =>
        page && { ...page, items: page.items.map((entry) => entry.id === item.id ? { ...entry, revoked: true } : entry) });
      void client.invalidateQueries({ queryKey: ['journeys'] });
      await forgetVenues(owner, item.id);
    },
  });
  const expired = item.expires_at && Date.parse(item.expires_at) <= updatedAt;
  const status = item.revoked ? 'Đã thu hồi' : expired ? 'Hết hạn' : item.claimed >= 50 ? 'Đã đủ 50 người' : '';
  return <Group>
    <Stamp>{journeyNames[item.kind]}{item.steps > 1 && ' · ' + item.steps + ' chặng'}</Stamp>
    <Heading>{item.title}</Heading>
    <Caption>Mở từ {new Date(item.unlock_at).toLocaleString('vi-VN')}</Caption>
    <Copy>{item.claimed} nhận  ·  {item.found} tìm thấy  ·  {item.opened} hoàn tất</Copy>
    {item.kind === 'venue' && <>
      {item.expires_at && <Caption>Hạn nhận mã {new Date(item.expires_at).toLocaleString('vi-VN')}</Caption>}
      {status ? <Copy>{status}</Copy> : <>
        {qr && <View style={{ alignSelf: 'center' }} accessible accessibilityLabel="Mã QR nhận hộp">
          <QRCode value={qr} size={Math.max(120, Math.min(width - 124, 238))} quietZone={16} />
        </View>}
        <Action label={qr ? 'Ẩn mã QR' : 'Hiện mã QR'} disabled={action.isPending}
          onPress={() => qr ? setQR(undefined) : action.mutate('display')} />
        <Action label="Chia sẻ mã nhận" subtle disabled={action.isPending} onPress={() => action.mutate('share')} />
      </>}
      {!item.revoked && !expired && <Action label="Thu hồi mã QR" subtle disabled={action.isPending}
          onPress={() => Alert.alert('Thu hồi mã QR?', 'Người mới sẽ không thể nhận hộp bằng mã này.', [
            { text: 'Hủy', style: 'cancel' },
            { text: 'Thu hồi', style: 'destructive', onPress: () => action.mutate('revoke') },
          ])} />}
      <Problem error={action.error} />
    </>}
  </Group>;
}
