export const STATUS_LABELS = { idea: 'Ideas', writing: 'In progress', done: 'Completed' } as const;
export type NoteStatus = keyof typeof STATUS_LABELS;
export interface WorkspaceFields {
  notebook?: string;
  status?: NoteStatus;
  is_archived?: boolean;
  reminder_at?: string | null;
  word_goal?: number;
}
export function replaceLiteral(text: string, search: string, replacement: string): { text: string; count: number } {
  if (!search) return { text, count: 0 };
  const parts = text.split(search);
  return { text: parts.join(replacement), count: parts.length - 1 };
}
export function goalProgress(words: number, goal: number) {
  return goal > 0 ? Math.min(100, Math.round(words / goal * 100)) : 0;
}
export function isReminderDue(date: string | null | undefined, now = Date.now()) {
  return Boolean(date && Number.isFinite(Date.parse(date)) && Date.parse(date) <= now);
}
export function formatTimer(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
