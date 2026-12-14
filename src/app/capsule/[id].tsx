import { useLocalSearchParams } from 'expo-router';

import { idSchema } from '@/domain/capsule';
import { CapsuleDetail } from '@/presentation/capsule-detail';
import { Copy, Page, Title } from '@/presentation/ui';

export default function CapsuleRoute() {
  const params = useLocalSearchParams();
  const id = idSchema.shape.id.safeParse(params.id);
  if (id.success) return <CapsuleDetail key={id.data} id={id.data} />;
  return <Page><Title>Mở hộp</Title><Copy>Liên kết hộp không hợp lệ.</Copy></Page>;
}
