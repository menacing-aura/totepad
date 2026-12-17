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

export type TextTransformation = 'uppercase' | 'lowercase' | 'title' | 'spaces';
export function transformText(text: string, mode: TextTransformation) {
  if (mode === 'uppercase') return text.toUpperCase();
  if (mode === 'lowercase') return text.toLowerCase();
  if (mode === 'title') return text.toLowerCase().replace(/\b\p{L}/gu, letter => letter.toUpperCase());
  return text.split('\n').map(line => line.replace(/[\t ]+/g, ' ').trim()).join('\n');
}

export function writingInsights(text: string) {
  const words = text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
  const sentences = text.split(/[.!?]+(?:\s|$)/).filter(part => part.trim()).length;
  const paragraphs = text.split(/\n+/).filter(part => part.trim()).length;
  const counts = new Map<string, number>();
  const stopWords = new Set('the a an and or but to of in on for is it that this with as at be are was i you we they my your'.split(' '));
  words.forEach(word => {
    const key = word.toLowerCase();
    if (key.length > 2 && !stopWords.has(key)) counts.set(key, (counts.get(key) || 0) + 1);
  });
  return {
    words: words.length, sentences, paragraphs,
    averageSentence: sentences ? Math.round(words.length / sentences) : 0,
    speakingSeconds: words.length ? Math.ceil(words.length / 130 * 60) : 0,
    frequent: [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8),
  };
}
