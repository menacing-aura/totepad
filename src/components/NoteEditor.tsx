import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import {
  Check, Loader2, Bold, Italic, Underline, Type, Highlighter, Sparkles, Wand2,
  FileText as Summary, ChevronDown, Heading2, Sticker, Undo2, Redo2,
  Image as ImageIcon, Brain, ListChecks, Palette, Share2, Maximize2, Minimize2, Eraser,
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
  DropdownMenuCheckboxItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { WritingTools } from "@/components/WritingTools";
import { TextStudio } from "@/components/TextStudio";
import { AdvancedWritingTools } from "@/components/AdvancedWritingTools";
import { WorkspaceBar } from "@/components/WorkspaceBar";
import { type WorkspaceFields } from "@/lib/writing-tools";
import { TagPicker } from "@/components/TagPicker";
import { ShareDialog } from "@/components/ShareDialog";

interface Note extends WorkspaceFields {
  id: string;
  title: string;
  content: string;
  updated_at: string;
  color?: string | null;
  is_public?: boolean;
  share_token?: string | null;
  user_id?: string;
}

interface Props {
  note: Note;
  onChange: (n: Note) => void;
  notebooks: string[];
  onWorkspaceUpdate: (patch: WorkspaceFields) => Promise<void>;
}

const FONTS = [
  { label: "Sans", value: "Inter, system-ui, sans-serif" },
  { label: "Serif", value: "Fraunces, Georgia, serif" },
  { label: "Mono", value: "ui-monospace, SFMono-Regular, Menlo, monospace" },
];

const SIZES = ["12", "14", "16", "18", "20", "24", "32"];
const COLORS = [
  { label: "None", value: null },
  { label: "Red", value: "#ef4444" },
  { label: "Amber", value: "#f59e0b" },
  { label: "Green", value: "#10b981" },
  { label: "Blue", value: "#3b82f6" },
  { label: "Violet", value: "#8b5cf6" },
  { label: "Pink", value: "#ec4899" },
];

export const NoteEditor = ({ note, onChange, notebooks, onWorkspaceUpdate }: Props) => {
  const { user } = useAuth();
  const [title, setTitle] = useState(note.title);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [font, setFont] = useState(FONTS[0].value);
  const [size, setSize] = useState("16");
  const [aiLoading, setAiLoading] = useState(false);
  const [deepThinking, setDeepThinking] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const stripHtml = (html: string) => {
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    return tmp.innerText;
  };

  const runAI = async (action: "summarize" | "improve" | "continue") => {
    if (!editorRef.current) return;
    const plain = stripHtml(editorRef.current.innerHTML).trim();
    if (!plain && action !== "summarize") {
      toast.error("Write something first");
      return;
    }
    setAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("notes-ai", {
        body: { action, title, content: plain, deep: deepThinking },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const out: string = data.text || "";
      const html = out.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
      if (action === "improve") {
        editorRef.current.innerHTML = html;
      } else if (action === "continue") {
        editorRef.current.innerHTML += `<br>${html}`;
      } else {
        editorRef.current.innerHTML += `<br><br><strong>Summary</strong><br>${html}`;
      }
      onContentInput();
      toast.success(deepThinking ? "AI done (deep)" : "AI done");
    } catch (e: any) {
      toast.error(e.message || "AI request failed");
    } finally {
      setAiLoading(false);
    }
  };

  const generateImage = async () => {
    const prompt = window.prompt("Describe the image to generate:");
    if (!prompt?.trim() || !editorRef.current) return;
    setAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("notes-ai", {
        body: { action: "image", prompt: prompt.trim() },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const url: string = data.imageUrl || "";
      if (!url) throw new Error("No image returned");
      editorRef.current.innerHTML += `<br><img src="${url}" alt="${prompt.replace(/"/g, "&quot;")}" style="max-width:100%;border-radius:8px;margin:8px 0;" /><br>`;
      onContentInput();
      toast.success("Image inserted");
    } catch (e: any) {
      toast.error(e.message || "Image generation failed");
    } finally {
      setAiLoading(false);
    }
  };

  const generateTitle = async () => {
    if (!editorRef.current) return;
    const plain = stripHtml(editorRef.current.innerHTML).trim();
    if (!plain) { toast.error("Write something first"); return; }
    setAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("notes-ai", {
        body: { action: "title", content: plain.slice(0, 4000) },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const t = (data.text || "").trim().replace(/^["'`]|["'`]$/g, "").slice(0, 80);
      if (!t) throw new Error("Empty title");
      setTitle(t);
      scheduleSave(t, contentRef.current);
      toast.success("Title generated");
    } catch (e: any) {
      toast.error(e.message || "Could not generate title");
    } finally {
      setAiLoading(false);
    }
  };

  const insertChecklist = () => {
    editorRef.current?.focus();
    document.execCommand(
      "insertHTML",
      false,
      '<ul style="list-style:none;padding-left:0"><li><input type="checkbox" style="margin-right:8px"> </li></ul>',
    );
    onContentInput();
  };

  const clearFormatting = () => {
    editorRef.current?.focus();
    document.execCommand("removeFormat");
    onContentInput();
  };

  const setColor = async (color: string | null) => {
    onChange({ ...note, color });
    const { error } = await supabase.from("notes").update({ color }).eq("id", note.id);
    if (error) toast.error("Could not save color");
  };


  const editorRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const [, refreshContent] = useState(0);
  const contentRef = useRef(note.content);

  useEffect(() => {
    setTitle(note.title);
    contentRef.current = note.content;
    if (editorRef.current) {
      // Render stored content. Supports both plain text (legacy) and HTML.
      editorRef.current.innerHTML = note.content || "";
    }

  }, [note.id]);

  const scheduleSave = (nextTitle: string, nextContent: string) => {
    if (timer.current) window.clearTimeout(timer.current);
    setSaving("saving");
    timer.current = window.setTimeout(async () => {
      const { data, error } = await supabase
        .from("notes")
        .update({ title: nextTitle.trim().slice(0, 200) || "Untitled", content: nextContent })
        .eq("id", note.id)
        .select()
        .maybeSingle();
      if (error) {
        toast.error("Failed to save");
        setSaving("idle");
        return;
      }
      if (data) onChange(data as Note);
      setSaving("saved");
      window.setTimeout(() => setSaving("idle"), 1500);
    }, 600);
  };

  const onTitleChange = (v: string) => {
    setTitle(v);
    refreshContent(v => v + 1);
    scheduleSave(v, contentRef.current);
  };

  const onContentInput = () => {
    if (!editorRef.current) return;
    contentRef.current = editorRef.current.innerHTML;
    refreshContent(v => v + 1);
    scheduleSave(title, contentRef.current);
  };

  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    onContentInput();
  };

  const applyFont = (v: string) => {
    setFont(v);
    exec("fontName", v);
  };

  const applySize = (v: string) => {
    setSize(v);
    editorRef.current?.focus();
    // Use CSS font-size via styleWithCSS for precise px sizing
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand("fontSize", false, "7"); // placeholder size 7
    // Replace the inserted size attributes with CSS
    const fonts = editorRef.current?.querySelectorAll('font[size="7"]');
    fonts?.forEach((el) => {
      const span = document.createElement("span");
      span.style.fontSize = `${v}px`;
      span.innerHTML = (el as HTMLElement).innerHTML;
      el.parentNode?.replaceChild(span, el);
    });
    onContentInput();
  };

  const plainText = stripHtml(contentRef.current || "");
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const charCount = plainText.length;
  const readMinutes = Math.max(1, Math.round(wordCount / 200));

  return (
    <div className="flex flex-col h-full relative studio-enter note-editor min-w-0" style={note.color ? { boxShadow: `inset 4px 0 0 ${note.color}` } : undefined}>
      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        noteId={note.id}
        isPublic={!!note.is_public}
        shareToken={note.share_token ?? null}
        onUpdate={(patch) => onChange({ ...note, ...patch })}
      />

      {!focusMode && (
      <div className="flex items-center justify-between px-3 md:px-10 py-3 md:py-4 border-b gap-2 flex-wrap">
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            Edited {new Date(note.updated_at).toLocaleString()}
          </span>
          {user && <TagPicker noteId={note.id} userId={user.id} />}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="hidden md:inline">{wordCount} words · {charCount} chars · {readMinutes} min read</span>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" title="Note color">
                <Palette className="h-4 w-4" style={note.color ? { color: note.color } : undefined} />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-2" align="end">
              <div className="flex gap-1.5">
                {COLORS.map((c) => (
                  <button
                    key={c.label}
                    onClick={() => setColor(c.value)}
                    className={`h-6 w-6 rounded-full border-2 ${note.color === c.value ? "border-foreground" : "border-transparent"}`}
                    style={{ background: c.value || "transparent", outline: c.value ? "none" : "1px dashed currentColor" }}
                    title={c.label}
                  />
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShareOpen(true)} title="Share">
            <Share2 className="h-4 w-4" style={note.is_public ? { color: "hsl(var(--primary))" } : undefined} />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setFocusMode(true)} title="Focus mode">
            <Maximize2 className="h-4 w-4" />
          </Button>
          <span className="flex items-center gap-1.5">
            {saving === "saving" && (<><Loader2 className="h-3 w-3 animate-spin" /> Saving…</>)}
            {saving === "saved" && (<><Check className="h-3 w-3" /> Saved</>)}
          </span>
        </div>
      </div>
      )}

      {!focusMode && <WorkspaceBar note={note} notebooks={notebooks} words={wordCount} onUpdate={onWorkspaceUpdate} />}
      {!focusMode && <WritingTools noteId={note.id} title={title} editor={editorRef} onEdit={onContentInput} onRestore={(nextTitle, html) => { setTitle(nextTitle); if(editorRef.current) editorRef.current.innerHTML = html; contentRef.current = html; refreshContent(v => v + 1); scheduleSave(nextTitle, html); }} />}

      {!focusMode && <TextStudio editor={editorRef} onEdit={onContentInput} />}
      {!focusMode && <AdvancedWritingTools editor={editorRef} onEdit={onContentInput} />}

      {/* Formatting toolbar */}
      {!focusMode && (
      <div className="flex items-center gap-1.5 flex-wrap px-3 md:px-10 py-2 border-b bg-secondary/30 overflow-x-auto">
        <Select value={font} onValueChange={applyFont}>
          <SelectTrigger className="h-8 w-[120px] text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {FONTS.map((f) => (
              <SelectItem key={f.value} value={f.value} style={{ fontFamily: f.value }}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={size} onValueChange={applySize}>
          <SelectTrigger className="h-8 w-[80px] text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {SIZES.map((s) => (
              <SelectItem key={s} value={s}>{s}px</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="w-px h-5 bg-border mx-1" />
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => exec("undo")} title="Undo">
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => exec("redo")} title="Redo">
          <Redo2 className="h-4 w-4" />
        </Button>
        <div className="w-px h-5 bg-border mx-1" />
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => exec("bold")} title="Bold">
          <Bold className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => exec("italic")} title="Italic">
          <Italic className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => exec("underline")} title="Underline">
          <Underline className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => exec("formatBlock", "H2")} title="Heading">
          <Heading2 className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={insertChecklist} title="Insert checklist">
          <ListChecks className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={clearFormatting} title="Clear formatting">
          <Eraser className="h-4 w-4" />
        </Button>
        <div className="w-px h-5 bg-border mx-1" />
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => { document.execCommand("styleWithCSS", false, "true"); exec("hiliteColor", "#fff59d"); }} title="Highlighter">
          <Sticker className="h-4 w-4" />
        </Button>
        <label className="inline-flex items-center gap-1 h-8 px-2 rounded-md hover:bg-accent cursor-pointer" title="Text color">
          <Type className="h-4 w-4" />
          <input
            type="color"
            defaultValue="#000000"
            onChange={(e) => exec("foreColor", e.target.value)}
            className="h-4 w-6 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <label className="inline-flex items-center gap-1 h-8 px-2 rounded-md hover:bg-accent cursor-pointer" title="Highlight color">
          <Highlighter className="h-4 w-4" />
          <input
            type="color"
            defaultValue="#fff59d"
            onChange={(e) => {
              document.execCommand("styleWithCSS", false, "true");
              exec("hiliteColor", e.target.value);
            }}
            className="h-4 w-6 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <div className="w-px h-5 bg-border mx-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="h-8 gap-1" disabled={aiLoading}>
              {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              AI <ChevronDown className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => runAI("summarize")}>
              <Summary className="h-4 w-4 mr-2" /> Summarize note
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => runAI("improve")}>
              <Wand2 className="h-4 w-4 mr-2" /> Improve writing
            </DropdownMenuItem>
          <DropdownMenuItem onClick={() => runAI("continue")}>
            <Sparkles className="h-4 w-4 mr-2" /> Continue writing
          </DropdownMenuItem>
          <DropdownMenuItem onClick={generateTitle}>
            <Wand2 className="h-4 w-4 mr-2" /> Generate title
          </DropdownMenuItem>
            <DropdownMenuItem onClick={generateImage}>
              <ImageIcon className="h-4 w-4 mr-2" /> Generate image
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={deepThinking}
              onCheckedChange={(v) => setDeepThinking(!!v)}
              onSelect={(e) => e.preventDefault()}
            >
              <Brain className="h-4 w-4 mr-2" /> Deeper thinking
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      )}

      {focusMode && (
        <Button
          variant="outline"
          type="button"
          onClick={() => setFocusMode(false)}
          className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md bg-card border shadow-sm hover:bg-accent"
          title="Exit focus mode"
        >
          <Minimize2 className="h-3.5 w-3.5" /> Exit focus
        </Button>
      )}

      <div className={`flex-1 overflow-auto ${focusMode ? "px-4 md:px-32 py-10 md:py-16" : "px-4 md:px-10 py-5 md:py-8"}`}>
        <Input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Untitled"
          maxLength={200}
          className="note-title border-0 px-0 text-2xl md:text-4xl font-semibold focus-visible:ring-0 shadow-none mb-4 md:mb-6 h-auto"
          style={{ fontFamily: "Fraunces, serif" }}
        />
        <div
          ref={editorRef}
          role="textbox"
          aria-label="Note content"
          aria-multiline="true"
          contentEditable
          suppressContentEditableWarning
          onInput={onContentInput}
          data-placeholder="Start writing…"
          className="note-body outline-none min-h-[60vh] text-base leading-8 paper-lines empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground"
          style={{ fontFamily: font, fontSize: `${size}px` }}
        />
      </div>
    </div>
  );
};
