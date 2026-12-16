import { useLocalSearchParams } from 'expo-router';
import { z } from 'zod';

import { NewJourney } from '@/presentation/new-journey';
import { Copy, Page } from '@/presentation/ui';

const kindSchema = z.enum(['group', 'trail', 'venue']);

export default function CreateJourney() {
  const kind = kindSchema.safeParse(useLocalSearchParams().kind);
  if (!kind.success) return <Page><Copy>Hãy chọn loại hành trình từ màn Hành trình của tôi.</Copy></Page>;
  return <NewJourney key={kind.data} kind={kind.data} />;
}
