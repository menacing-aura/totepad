import { useEffect, useState, type RefObject } from 'react';
import { Search, ListTree, Timer, Play, Pause, RotateCcw, Volume2, Square, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { formatTimer, replaceLiteral } from '@/lib/writing-tools';
import { toast } from 'sonner';
interface Revision { id:string; title:string; content:string; created_at:string }
interface Props {noteId:string; title:string; editor:RefObject<HTMLDivElement>; onEdit:()=>void; onRestore:(title:string,content:string)=>void}
export function WritingTools({noteId,title,editor,onEdit,onRestore}: Props) {
  const [tool,setTool] = useState<string|null>(null);
  const [find,setFind] = useState(''); const [replacement,setReplacement] = useState('');
  const [seconds,setSeconds] = useState(1500); const [running,setRunning] = useState(false);
  const [speaking,setSpeaking] = useState(false);
  const [revisions,setRevisions] = useState<Revision[]>([]); const [loading,setLoading] = useState(false);
  const [preview,setPreview] = useState<Revision|null>(null);
  const [headings,setHeadings] = useState<{text:string;index:number}[]>([]);
  useEffect(() => {
    if(!running) return;
    const end=Date.now()+seconds*1000;
    const interval=window.setInterval(() => {const left=Math.max(0,Math.ceil((end-Date.now())/1000));setSeconds(left);if(left===0){setRunning(false);toast.success('Focus session complete');}},250);
    return () => window.clearInterval(interval);
  },[running]);
  useEffect(() => () => {if('speechSynthesis' in window) window.speechSynthesis.cancel();},[]);
  const openHistory=async()=>{setTool('history');setLoading(true);setPreview(null);const {data,error}=await supabase.from('note_revisions').select('id,title,content,created_at').eq('note_id',noteId).order('created_at',{ascending:false}).limit(100);if(error) toast.error('Could not load history');setRevisions(data || []);setLoading(false);};
  const read=()=>{if(!('speechSynthesis' in window)){toast.error('Read aloud is not supported in this browser');return;}if(speaking){window.speechSynthesis.cancel();setSpeaking(false);return;}const text=editor.current?.innerText || '';if(!text.trim()) {toast.error('Write something first');return;}const utterance=new SpeechSynthesisUtterance(`${title}. ${text}`);utterance.onend=()=>setSpeaking(false);utterance.onerror=()=>setSpeaking(false);window.speechSynthesis.speak(utterance);setSpeaking(true);};
  const replace=()=>{const root=editor.current;if(!root || !find) return;const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const nodes:Text[]=[];while(walker.nextNode()) nodes.push(walker.currentNode as Text);let count=0;nodes.forEach(node=>{const result=replaceLiteral(node.data,find,replacement);node.data=result.text;count+=result.count;});if(count) onEdit();toast.success(`${count} replacements`);};
  const outline=()=>{setHeadings(Array.from(editor.current?.querySelectorAll('h1,h2,h3,h4,h5,h6') || []).map((el,index)=>({text:el.textContent || 'Heading',index})));setTool('outline');};
  return <>
    <div className="flex items-center flex-wrap gap-1 px-3 md:px-10 py-2 border-b bg-background/70">
      <span className="text-[10px] uppercase tracking-widest text-muted-foreground mr-2">Writing studio</span>
      <Button variant="ghost" size="icon" className="h-8 w-8" title="Find and replace" onClick={()=>setTool('find')}><Search className="h-4 w-4"/></Button>
      <Button variant="ghost" size="icon" className="h-8 w-8" title="Document outline" onClick={outline}><ListTree className="h-4 w-4"/></Button>
      <Button variant="ghost" size="sm" className="h-8 gap-2 font-mono text-xs" title="Focus timer" onClick={()=>setTool('timer')}><Timer className="h-4 w-4"/>{formatTimer(seconds)}{running && <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse"/>}</Button>
      <Button variant="ghost" size="icon" className="h-8 w-8" title={speaking?'Stop reading':'Read aloud'} onClick={read}>{speaking ? <Square className="h-4 w-4"/> : <Volume2 className="h-4 w-4"/>}</Button>
      <Button variant="ghost" size="icon" className="h-8 w-8" title="Revision history" onClick={openHistory}><History className="h-4 w-4"/></Button>
    </div>
    <Dialog open={!!tool} onOpenChange={v=>{if(!v)setTool(null);}}><DialogContent className="max-w-lg max-h-[85vh] overflow-auto"><DialogTitle>{tool==='find'?'Find & replace':tool==='outline'?'Document outline':tool==='timer'?'Focus session':'Revision history'}</DialogTitle><DialogDescription>{tool==='history'?'Previous saved versions':tool==='timer'?'Time for your next idea':tool==='outline'?'Headings in this note':'Case-sensitive text matches'}</DialogDescription>
      {tool==='find' && <form className="space-y-3" onSubmit={e=>{e.preventDefault();replace();}}><Input autoFocus aria-label="Find text" placeholder="Find text" value={find} onChange={e=>setFind(e.target.value)}/><Input aria-label="Replace with" placeholder="Replace with" value={replacement} onChange={e=>setReplacement(e.target.value)}/><Button type="submit" disabled={!find}>Replace all</Button></form>}
      {tool==='outline' && <div className="space-y-1">{headings.length ? headings.map(h=><Button key={h.index} variant="ghost" className="w-full justify-start text-left whitespace-normal h-auto" onClick={()=>{setTool(null);window.setTimeout(()=>editor.current?.querySelectorAll('h1,h2,h3,h4,h5,h6')[h.index]?.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),100);}}>{h.text}</Button>) : <p className="text-muted-foreground text-sm">No headings yet.</p>}</div>}
      {tool==='timer' && <div className="text-center space-y-6 py-4"><p className="text-6xl font-mono tabular-nums text-primary">{formatTimer(seconds)}</p><div className="flex justify-center gap-2">{[15,25,45].map(m=><Button key={m} variant="outline" disabled={running} onClick={()=>setSeconds(m*60)}>{m} min</Button>)}</div><div className="flex justify-center gap-3"><Button size="icon" title={running?'Pause timer':'Start timer'} onClick={()=>{if(!seconds)setSeconds(1500);setRunning(!running);}}>{running?<Pause/>:<Play/>}</Button><Button size="icon" variant="outline" title="Reset timer" onClick={()=>{setRunning(false);setSeconds(1500);}}><RotateCcw/></Button></div></div>}
      {tool==='history' && <div className="space-y-2">{loading?<p>Loading history…</p>:!revisions.length?<p className="text-sm text-muted-foreground">Your next edit will create the first revision.</p>:revisions.map(r=><Button key={r.id} className="w-full h-auto py-3 justify-between gap-3" variant="outline" onClick={()=>setPreview(r)}><span className="truncate">{r.title}</span><span className="text-xs text-muted-foreground shrink-0">{new Date(r.created_at).toLocaleString()}</span></Button>)}{preview && <div className="border-t pt-4 space-y-3"><h3 className="font-semibold">{preview.title}</h3><p className="text-sm whitespace-pre-wrap max-h-40 overflow-auto">{new DOMParser().parseFromString(preview.content,'text/html').body.textContent}</p><Button onClick={()=>{onRestore(preview.title,preview.content);setTool(null);toast.success('Revision restored; saving…');}}>Restore this version</Button></div>}</div>}
    </DialogContent></Dialog>
  </>;
}
