import type { LocalDraft } from './local-draft';

export const draftTemplates = [
  { id: 'birthday', label: 'Sinh nhật' },
  { id: 'old-cafe', label: 'Hẹn ở quán cũ' },
  { id: 'next-year', label: 'Gửi mình một năm sau' },
] as const;

export type DraftTemplate = typeof draftTemplates[number]['id'];

export function draftTemplateValues(template: DraftTemplate, now: number, username: string): Partial<LocalDraft> {
  const date = new Date(now);
  switch (template) {
    case 'birthday':
      date.setDate(date.getDate() + 1);
      date.setHours(18, 0, 0, 0);
      return {
        title: 'Chúc mừng sinh nhật!',
        message: 'Chúc bạn có một tuổi mới thật vui. Mình muốn để lại ở đây một kỷ niệm cho bạn.',
        unlockAt: date.toISOString(),
      };
    case 'old-cafe': {
      const daysUntilSaturday = (6 - date.getDay() + 7) % 7 || 7;
      date.setDate(date.getDate() + daysUntilSaturday);
      date.setHours(17, 0, 0, 0);
      return {
        title: 'Hẹn ở quán cũ',
        message: 'Hẹn bạn quay lại chỗ quen. Mình để một lời nhắn ở đây cho lần gặp tới.',
        unlockAt: date.toISOString(),
      };
    }
    case 'next-year': {
      const year = date.getFullYear() + 1;
      const month = date.getMonth();
      const lastDay = new Date(year, month + 1, 0).getDate();
      date.setFullYear(year, month, Math.min(date.getDate(), lastDay));
      return {
        title: 'Gửi mình một năm sau',
        message: 'Chào mình của một năm sau. Hôm nay mình muốn ghi lại một điều mà sau này vẫn muốn nhớ.',
        unlockAt: date.toISOString(),
        audience: 'recipient',
        username,
      };
    }
  }
}
