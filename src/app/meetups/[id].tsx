import { useLocalSearchParams } from 'expo-router';
import { z } from 'zod';

import { MeetupScreen } from '@/presentation/meetup';
import { Copy, Page } from '@/presentation/ui';

export default function MeetupRoute() {
  const id = z.uuid().safeParse(useLocalSearchParams().id);
  if (!id.success) return <Page><Copy>Mã cuộc hẹn không hợp lệ.</Copy></Page>;
  return <MeetupScreen key={id.data} id={id.data} />;
}
