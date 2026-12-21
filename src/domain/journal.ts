import type { z } from 'zod';

import type { Card, entrySchema, InboxItem, Point } from './capsule';

export type Memory = z.infer<typeof entrySchema>;

export function waitingMail(items: InboxItem[]) {
  // Server order within each group. A local clock cannot promote a locked box.
  return [...items.filter(item => item.status === 'due'), ...items.filter(item => item.status === 'not_due')].slice(0, 2);
}

function normalize(text: string) {
  return text.toLowerCase().replaceAll('đ', 'd').normalize('NFD').replace(/\p{M}/gu, '');
}

export function searchMemories(entries: Memory[], input: string) {
  const query = normalize(input.trim());
  return query ? entries.filter(entry => normalize(entry.title).includes(query)) : entries;
}

export function highlight(entries: Memory[], today: Date) {
  return entries.find(entry => {
    const opened = new Date(entry.unlocked_at);
    return opened.getDate() === today.getDate() && opened.getMonth() === today.getMonth()
      && opened.getFullYear() < today.getFullYear();
  }) ?? entries[0];
}

// Directions are for the pin diagram only. Never infer an unlock or a radar target.
export function pinDiagram(origin: Point, cards: Card[]) {
  return cards.flatMap(card => {
    if (card.discovery_mode !== 'pin' || !card.center) return [];
    const radians = Math.PI / 180;
    const lat = origin.latitude * radians;
    const target = card.center.latitude * radians;
    const delta = (card.center.longitude - origin.longitude) * radians;
    const east = Math.sin(delta) * Math.cos(target);
    const north = Math.cos(lat) * Math.sin(target) - Math.sin(lat) * Math.cos(target) * Math.cos(delta);
    const length = Math.hypot(east, north);
    const radius = Math.min(1, Math.max(0, card.distance_m / 2000));
    return [{ card, x: length ? radius * east / length : 0, y: length ? -radius * north / length : 0 }];
  });
}
