import type { Card, Point } from '@/domain/capsule';
import { Copy } from './ui';

export function CapsuleMap({ cards }: { center: Point; cards: Card[]; open: (id: string) => void }) {
  return <Copy>{cards.filter((card) => card.center).length} hộp có ghim gần đây.</Copy>;
}
