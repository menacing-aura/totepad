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

export function resizeTable(cells: string[][], rows: number, columns: number) {
  const height = Math.max(1, Math.min(12, Math.floor(rows) || 1));
  const width = Math.max(1, Math.min(8, Math.floor(columns) || 1));
  return Array.from({length: height}, (_, row) => Array.from({length: width}, (_, column) => cells[row]?.[column] || ''));
}
export function tableHtml(cells: string[][], caption: string, header: boolean) {
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const rows = resizeTable(cells, cells.length, cells[0]?.length || 1);
  const renderRow = (row: string[], heading: boolean) => `<tr>${row.map(cell => `<${heading ? 'th scope="col"' : 'td'} style="border:1px solid currentColor;padding:8px;text-align:left;vertical-align:top">${escape(cell).replace(/\n/g, '<br>') || '<br>'}</${heading ? 'th' : 'td'}>`).join('')}</tr>`;
  return `<table style="border-collapse:collapse;width:100%;margin:16px 0;table-layout:fixed;overflow-wrap:anywhere">${caption.trim() ? `<caption style="text-align:left;font-weight:600;padding:8px 0">${escape(caption)}</caption>` : ''}${header ? `<thead>${renderRow(rows[0], true)}</thead>` : ''}<tbody>${rows.slice(header ? 1 : 0).map(row => renderRow(row, false)).join('')}</tbody></table><p><br></p>`;
}
export interface WritingIssue {start: number; end: number; text: string; kind: 'repetition' | 'long' | 'filler'; advice: string; replacement?: string}
export function reviewWriting(text: string): WritingIssue[] {
  const issues: WritingIssue[] = [];
  for (const match of text.matchAll(/\b([a-z]+)(\s+)\1\b/gi)) {
    issues.push({start:match.index!,end:match.index!+match[0].length,text:match[0],kind:'repetition',advice:'This word appears twice in a row.',replacement:match[1]});
  }
  for (const match of text.matchAll(/[^.!?\n]+[.!?]?/g)) {
    if ((match[0].match(/[\p{L}\p{N}]+/gu) || []).length > 25) {
      issues.push({start:match.index!,end:match.index!+match[0].length,text:match[0].trim(),kind:'long',advice:'Over 25 words. Consider splitting this sentence for clarity.'});
    }
  }
  for (const match of text.matchAll(/\b(very|really|basically|actually|just)\b/gi)) {
    issues.push({start:match.index!,end:match.index!+match[0].length,text:match[0],kind:'filler',advice:'Check whether this word adds meaning. Keep it when it does.'});
  }
  return issues.sort((a,b) => a.start-b.start || a.end-b.end);
}
export function textRange(root: HTMLElement, start: number, end: number): Range | null {
  if (start < 0 || end <= start) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let offset = 0; let found = false;
  while(walker.nextNode()) {
    const node = walker.currentNode as Text;
    const next = offset + node.length;
    if (!found && start < next) {range.setStart(node, start-offset);found=true;}
    if (found && end <= next) {range.setEnd(node, end-offset);return range;}
    offset=next;
  }
  return null;
}
