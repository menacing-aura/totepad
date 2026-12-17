import { useRef, useState, type RefObject } from 'react';
import { BarChart3, CaseSensitive, CalendarDays, List, ListOrdered, Quote, Strikethrough, AlignLeft, AlignCenter, AlignRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { transformText, writingInsights, formatTimer, type TextTransformation } from '@/lib/writing-tools';
import { toast } from 'sonner';

interface Props { editor: RefObject<HTMLDivElement>; onEdit: () => void }
const transformations: { mode: TextTransformation; label: string }[] = [
  { mode: 'uppercase', label: 'UPPERCASE' }, { mode: 'lowercase', label: 'lowercase' },
  { mode: 'title', label: 'Title Case' }, { mode: 'spaces', label: 'Clean extra spaces' },
];
export function TextStudio({ editor, onEdit }: Props) {
  const [panel, setPanel] = useState<'text' | 'insights' | null>(null);
  const [selected, setSelected] = useState('');
  const [mode, setMode] = useState<TextTransformation>('uppercase');
  const [text, setText] = useState('');
  const range = useRef<Range | null>(null);
  const command = (name: string, value?: string) => {
    editor.current?.focus();
    if (document.execCommand(name, false, value)) onEdit();
  };
  const openTransform = () => {
    const selection = window.getSelection();
    const current = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!current || current.collapsed || !editor.current?.contains(current.commonAncestorContainer)) {
      toast.info('Select text in your note first'); return;
    }
    range.current = current.cloneRange(); setSelected(current.toString()); setMode('uppercase'); setPanel('text');
  };
  const apply = () => {
    const current = range.current;
    if (!current || !editor.current?.contains(current.commonAncestorContainer)) { setPanel(null); return; }
    setPanel(null);
    // Run after dialog focus cleanup so the restored selection remains in the editor.
    window.setTimeout(() => {
      editor.current?.focus();
      const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(current);
      command('insertText', transformText(selected, mode));
    }, 0);
  };
  const insights = writingInsights(text);
  return <>
    <div className="flex flex-wrap items-center gap-1 px-3 md:px-10 py-2 border-b bg-secondary/20" aria-label="Extra writing tools">
      <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" onMouseDown={e => e.preventDefault()} onClick={openTransform}><CaseSensitive className="h-4 w-4"/>Transform text</Button>
      <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => {setText(editor.current?.innerText || '');setPanel('insights');}}><BarChart3 className="h-4 w-4"/>Writing insights</Button>
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Insert date and time" title="Insert date and time" onMouseDown={e => e.preventDefault()} onClick={() => command('insertText', new Date().toLocaleString())}><CalendarDays className="h-4 w-4"/></Button>
      {[
        {label:'Bullet list',name:'insertUnorderedList',icon:List},
        {label:'Numbered list',name:'insertOrderedList',icon:ListOrdered},
        {label:'Block quote',name:'formatBlock',value:'blockquote',icon:Quote},
        {label:'Strikethrough',name:'strikeThrough',icon:Strikethrough},
        {label:'Align left',name:'justifyLeft',icon:AlignLeft},
        {label:'Align center',name:'justifyCenter',icon:AlignCenter},
        {label:'Align right',name:'justifyRight',icon:AlignRight},
      ].map(item => <Button key={item.label} variant="ghost" size="icon" className="h-8 w-8" aria-label={item.label} title={item.label} onMouseDown={e => e.preventDefault()} onClick={() => command(item.name, item.value)}><item.icon className="h-4 w-4"/></Button>)}
    </div>
    <Dialog open={!!panel} onOpenChange={open => {if(!open)setPanel(null);}}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-auto" onCloseAutoFocus={e => e.preventDefault()}>
        <DialogTitle>{panel === 'text' ? 'Transform selected text' : 'Writing insights'}</DialogTitle>
        <DialogDescription>{panel === 'text' ? 'Preview your change. Applying it replaces the selection with plain text; Undo can restore it.' : 'A snapshot of this note. Speaking time estimates 130 words per minute.'}</DialogDescription>
        {panel === 'text' ? <div className="space-y-4">
          <div className="flex flex-wrap gap-2">{transformations.map(item => <Button key={item.mode} variant={mode === item.mode ? 'default' : 'outline'} size="sm" aria-pressed={mode === item.mode} onClick={() => setMode(item.mode)}>{item.label}</Button>)}</div>
          <div className="rounded-lg border bg-secondary/30 p-4 whitespace-pre-wrap break-words max-h-64 overflow-auto" role="region" aria-label="Transformation preview">{transformText(selected, mode)}</div>
          <Button onClick={apply}>Apply to selection</Button>
        </div> : <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">{[
            ['Words', insights.words], ['Sentences', insights.sentences], ['Paragraphs', insights.paragraphs],
            ['Words per sentence', insights.averageSentence], ['Speaking time', formatTimer(insights.speakingSeconds)],
          ].map(([label, value]) => <div key={label} className="rounded-xl border bg-secondary/30 p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-semibold mt-1">{value}</p></div>)}</div>
          <div><h3 className="font-medium mb-2">Repeated words</h3><p className="text-xs text-muted-foreground mb-3">Common English words are excluded. Counts aren’t writing-quality scores.</p>
            <div className="flex flex-wrap gap-2">{insights.frequent.length ? insights.frequent.map(([word, count]) => <span key={word} className="rounded-full border px-3 py-1 text-sm">{word} · {count}</span>) : <p className="text-sm text-muted-foreground">No repeated words to show.</p>}</div>
          </div>
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}