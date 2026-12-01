import type { Card } from '@/domain/capsule';

export function alertsEnabled() { return false; }
export async function setAlerts(enabled: boolean) {
  if (enabled) throw new Error('Thông báo vị trí có trên iOS và Android.');
}
export async function monitor(_cards: Card[]) {}
