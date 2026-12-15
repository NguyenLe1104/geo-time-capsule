import type { MemoryKind } from '@/domain/anniversary';

export async function clearAnniversaries() {}
export async function anniversaryEnabled(_owner: string, _kind: MemoryKind, _id: string) { return false; }
export async function setAnniversary(_owner: string, _kind: MemoryKind, _id: string, _openedAt: string, _enabled: boolean): Promise<boolean> {
  throw new Error('Nhắc kỷ niệm chỉ dùng trên Android và iOS.');
}
