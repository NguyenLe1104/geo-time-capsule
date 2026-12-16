export type MemoryKind = 'capsule' | 'meetup';

// Repeat at the local time of opening. February 28 keeps leap-day memories annual.
export function anniversaryTime(openedAt: string) {
  const date = new Date(openedAt);
  if (!Number.isFinite(date.valueOf())) throw new Error('Ngày mở chưa hợp lệ.');
  const month = date.getMonth();
  const day = month === 1 && date.getDate() === 29 ? 28 : date.getDate();
  return { month, day, hour: date.getHours(), minute: date.getMinutes() };
}
