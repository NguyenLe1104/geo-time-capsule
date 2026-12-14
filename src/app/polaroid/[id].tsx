import { useLocalSearchParams } from 'expo-router';

import { idSchema } from '@/domain/capsule';
import { PolaroidScreen } from '@/presentation/polaroid';
import { Copy, Page, Title } from '@/presentation/ui';

export default function PolaroidRoute() {
  const { id } = useLocalSearchParams();
  const parsed = idSchema.shape.id.safeParse(id);
  return parsed.success ? <PolaroidScreen key={parsed.data} id={parsed.data} /> :
    <Page><Title>Thẻ Polaroid</Title><Copy>Liên kết hộp không hợp lệ.</Copy></Page>;
}
