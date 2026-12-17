import { useRef, useState, type RefObject } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import { Table2, FileCode2, ScanText, Plus, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { resizeTable, tableHtml, reviewWriting, textRange, type WritingIssue } from '@/lib/writing-tools';
import { toast } from 'sonner';

const markdownElements = ['h1','h2','h3','h4','h5','h6','p','strong','em','blockquote','ul','ol','li','a','code','pre','hr','br'];
export function markdownHtml(markdown: string) {
  return renderToStaticMarkup(<ReactMarkdown skipHtml allowedElements={markdownElements}>{markdown}</ReactMarkdown>);
}
interface Props {editor: RefObject<HTMLDivElement>; onEdit: () => void}
export function AdvancedWritingTools({editor,onEdit}: Props) {
  const [tool,setTool] = useState<'table'|'markdown'|'review'|null>(null);
  const [cells,setCells] = useState<string[][]>([['',''],['',''],['','']]);
  const [caption,setCaption] = useState('');
  const [header,setHeader] = useState(true);
  const [editing,setEditing] = useState(false);
  const [markdown,setMarkdown] = useState('');
  const [reviewText,setReviewText] = useState('');
  const [issues,setIssues] = useState<WritingIssue[]>([]);
  const [filter,setFilter] = useState('all');
  const savedRange = useRef<Range|null>(null);
  const existingTable = useRef<HTMLTableElement|null>(null);
  const capture = () => {
    const selection=window.getSelection();
    const range=selection?.rangeCount ? selection.getRangeAt(0) : null;
    savedRange.current=range && editor.current?.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
  };
  const openTable = () => {
    capture();
    const node=savedRange.current?.startContainer;
    const parent=node instanceof Element ? node : node?.parentElement;
    const table=parent?.closest('table') as HTMLTableElement|null;
    existingTable.current=table && editor.current?.contains(table) ? table : null;
    if(existingTable.current) {
      const current=existingTable.current;
      if(current.rows.length>12 || Array.from(current.rows).some(row=>row.cells.length>8 || Array.from(row.cells).some(cell=>cell.colSpan!==1 || cell.rowSpan!==1))) {
        toast.info('This builder supports simple tables up to 12 rows and 8 columns.');return;
      }
      setCells(resizeTable(Array.from(current.rows).map(row=>Array.from(row.cells).map(cell=>cell.innerText)),current.rows.length,current.rows[0]?.cells.length || 1));
      setCaption(current.caption?.textContent || '');setHeader(!!current.querySelector('th'));setEditing(true);
    } else {setCells([['',''],['',''],['','']]);setCaption('');setHeader(true);setEditing(false);}
    setTool('table');
  };
  const insert = (html: string) => {
    const root=editor.current;if(!root)return;
    const range=savedRange.current;
    const table=existingTable.current;
    setTool(null);
    window.setTimeout(() => {
      root.focus();
      const selection=window.getSelection(); const target=document.createRange();
      if(table && root.contains(table)) target.selectNode(table);
      else if(range && root.contains(range.commonAncestorContainer)) {target.setStart(range.startContainer,range.startOffset);target.setEnd(range.endContainer,range.endOffset);}
      else {target.selectNodeContents(root);target.collapse(false);}
      selection?.removeAllRanges();selection?.addRange(target);
      if(document.execCommand('insertHTML',false,html)) {onEdit();toast.success('Added to your note; saving…');}
      else toast.error('Could not insert. Click in your note and try again.');
    },0);
  };
  const openMarkdown = () => {capture();existingTable.current=null;setMarkdown('');setTool('markdown');};
  const openReview = () => {
    const text=editor.current?.textContent || '';
    setReviewText(text);setIssues(reviewWriting(text));setFilter('all');setTool('review');
  };
  const navigateIssue = (issue: WritingIssue, fix: boolean) => {
    const root=editor.current;if(!root)return;
    if(root.textContent!==reviewText) {toast.info('Your note changed. Run the review again.');openReview();return;}
    const range=textRange(root,issue.start,issue.end);if(!range)return;
    setTool(null);
    window.setTimeout(() => {
      root.focus();const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
      range.startContainer.parentElement?.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      if(fix && issue.replacement!==undefined && document.execCommand('insertText',false,issue.replacement)) onEdit();
    },0);
  };
  const changeSize = (rows: number, columns: number) => setCells(current=>resizeTable(current,rows,columns));
  return <>
    <div className="flex flex-wrap gap-1 px-3 md:px-10 py-2 border-b bg-primary/5">
      <Button variant="ghost" size="sm" className="h-8 text-xs gap-2" onMouseDown={e=>e.preventDefault()} onClick={openTable}><Table2 className="h-4 w-4"/>Table builder</Button>
      <Button variant="ghost" size="sm" className="h-8 text-xs gap-2" onMouseDown={e=>e.preventDefault()} onClick={openMarkdown}><FileCode2 className="h-4 w-4"/>Markdown composer</Button>
      <Button variant="ghost" size="sm" className="h-8 text-xs gap-2" onClick={openReview}><ScanText className="h-4 w-4"/>Writing review</Button>
    </div>
    <Dialog open={!!tool} onOpenChange={open=>{if(!open)setTool(null);}}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-3xl max-h-[85vh] overflow-auto" onCloseAutoFocus={e=>e.preventDefault()}>
        <DialogTitle>{tool==='table'?(editing?'Edit table':'Table builder'):tool==='markdown'?'Markdown composer':'Writing review'}</DialogTitle>
        <DialogDescription>{tool==='table'?'Create structured notes. To edit a saved table, click inside it and reopen this tool. Resizing removes cells outside the new size.':tool==='markdown'?'Draft headings, lists, links, and code with a live preview. Insert at your cursor, or replace selected text. Images and raw HTML are not inserted.':'Simple English writing checks, not AI or a grammar verdict. Nothing changes until you choose a fix.'}</DialogDescription>
        {tool==='table' && <div className="space-y-4">
          <Input aria-label="Table caption" placeholder="Table caption (optional)" value={caption} maxLength={200} onChange={e=>setCaption(e.target.value)}/>
          <div className="flex flex-wrap gap-4 items-center">
            <div className="flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Remove row" disabled={cells.length===1} onClick={()=>changeSize(cells.length-1,cells[0].length)}><Minus className="h-4 w-4"/></Button><span className="text-sm">{cells.length} rows</span><Button variant="outline" size="icon" aria-label="Add row" disabled={cells.length===12} onClick={()=>changeSize(cells.length+1,cells[0].length)}><Plus className="h-4 w-4"/></Button></div>
            <div className="flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Remove column" disabled={cells[0].length===1} onClick={()=>changeSize(cells.length,cells[0].length-1)}><Minus className="h-4 w-4"/></Button><span className="text-sm">{cells[0].length} columns</span><Button variant="outline" size="icon" aria-label="Add column" disabled={cells[0].length===8} onClick={()=>changeSize(cells.length,cells[0].length+1)}><Plus className="h-4 w-4"/></Button></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={header} onChange={e=>setHeader(e.target.checked)}/>First row is a header</label>
          </div>
          <div className="overflow-x-auto rounded-lg border p-2"><div style={{display:'grid',gridTemplateColumns:`repeat(${cells[0].length}, minmax(120px, 1fr))`,gap:8}}>{cells.flatMap((row,r)=>row.map((cell,c)=><Input key={`${r}-${c}`} aria-label={`Row ${r+1}, column ${c+1}`} className={header && r===0?'bg-secondary font-semibold':''} value={cell} maxLength={2000} onChange={e=>setCells(current=>current.map((line,i)=>line.map((value,j)=>i===r&&j===c?e.target.value:value)))}/>))}</div></div>
          <Button onClick={()=>insert(tableHtml(cells,caption,header))}>{editing?'Update table':'Insert table'}</Button>
        </div>}
        {tool==='markdown' && <div className="space-y-4">
          <p className="text-xs text-muted-foreground">Use # for headings, **bold**, *italic*, - for lists, and [label](https://example.com) for links. Your draft is temporary until inserted.</p>
          <div className="grid md:grid-cols-2 gap-4"><Textarea aria-label="Markdown draft" placeholder="# Your next idea" maxLength={50000} className="min-h-[260px] font-mono text-sm" value={markdown} onChange={e=>setMarkdown(e.target.value)}/><div role="region" aria-label="Markdown preview" className="rounded-lg border bg-card p-4 overflow-auto max-h-96 prose prose-sm dark:prose-invert max-w-none break-words">{markdown.trim()?<ReactMarkdown skipHtml allowedElements={markdownElements} components={{a:({children})=><span className="underline text-primary">{children}</span>}}>{markdown}</ReactMarkdown>:<p className="text-muted-foreground">Your formatted preview appears here.</p>}</div></div>
          <Button disabled={!markdown.trim()} onClick={()=>insert(markdownHtml(markdown))}>Insert formatted draft</Button>
        </div>}
        {tool==='review' && <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">{[['repetition','Repeated words'],['long','Long sentences'],['filler','Possible fillers']].map(([kind,label])=><div key={kind} className="rounded-xl border bg-secondary/40 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-semibold">{issues.filter(issue=>issue.kind===kind).length}</p></div>)}</div>
          <div className="flex flex-wrap gap-2">{[['all','All checks'],['repetition','Repetitions'],['long','Long sentences'],['filler','Fillers']].map(([kind,label])=><Button key={kind} size="sm" variant={filter===kind?'default':'outline'} aria-pressed={filter===kind} onClick={()=>setFilter(kind)}>{label}</Button>)}</div>
          <div className="space-y-3">{issues.filter(issue=>filter==='all'||issue.kind===filter).map((issue,index)=><div key={`${issue.start}-${issue.kind}`} className="rounded-xl border p-4 space-y-2"><p className="font-medium break-words whitespace-pre-wrap">{issue.text}</p><p className="text-sm text-muted-foreground">{issue.advice}</p><div className="flex gap-2"><Button size="sm" variant="outline" aria-label={`Show suggestion ${index+1} in note`} onClick={()=>navigateIssue(issue,false)}>Show in note</Button>{issue.kind==='repetition'&&<Button size="sm" onClick={()=>navigateIssue(issue,true)}>Fix repetition</Button>}</div></div>)}</div>
          {!issues.filter(issue=>filter==='all'||issue.kind===filter).length && <p className="text-sm text-muted-foreground">{reviewText.trim()?'No suggestions in this category.':'Write something in your note to review it.'}</p>}
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}