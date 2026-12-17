import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NoteEditor } from "@/components/NoteEditor";
import { AIChatDialog } from "@/components/AIChatDialog";
import { KeyboardShortcutsDialog } from "@/components/KeyboardShortcutsDialog";
import { CommandPalette } from "@/components/CommandPalette";
import { StatsDialog } from "@/components/StatsDialog";
import { TemplatePicker, type NoteTemplate } from "@/components/TemplatePicker";
import {
  BookOpen, Plus, Search, Trash2, LogOut, FileText, ExternalLink, Download, FileDown,
  Menu, Pin, PinOff, Moon, Sun, Settings, Keyboard, ArrowUpDown, BarChart3, Copy as CopyIcon,
  Undo2, ArchiveRestore, Command as CmdIcon, Printer, ClipboardCopy, Upload, DatabaseBackup,
} from "lucide-react";

import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import jsPDF from "jspdf";
import { ProjectBoard } from "@/components/ProjectBoard";
import { type WorkspaceFields, isReminderDue } from "@/lib/writing-tools";
import { Archive, Columns3, FolderOpen, Bell, ShieldCheck } from "lucide-react";

interface Note extends WorkspaceFields {
  id: string;
  title: string;
  content: string;
  updated_at: string;
  created_at: string;
  user_id: string;
  pinned: boolean;
  color: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  share_token: string | null;
  is_public: boolean;
}

type SortMode = "updated" | "created" | "alpha";
type View = "active" | "trash" | "archive" | "board" | "reminders";

const Notes = () => {
  const { user, signOut } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const [notes, setNotes] = useState<Note[]>([]);
  const [trash, setTrash] = useState<Note[]>([]);
  const [view, setView] = useState<View>("active");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [notebookFilter, setNotebookFilter] = useState("all");
  const notified = useRef(new Set<string>());
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [leavingIds, setLeavingIds] = useState<Set<string>>(new Set());
  const [sortMode, setSortMode] = useState<SortMode>(() => (localStorage.getItem("sortMode") as SortMode) || "updated");
  const isMobile = useIsMobile();
  const searchRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);


  useEffect(() => {
    document.title = "TOTE NOTEPAD — Your notes";
    load();
  }, []);

  useEffect(() => { localStorage.setItem("sortMode", sortMode); }, [sortMode]);

  const load = async () => {
    // Best-effort purge of >30 day trash before fetching.
    try { await supabase.rpc("purge_old_trash"); } catch { /* ignore */ }
    const { data, error } = await supabase
      .from("notes")
      .select("*")
      .order("pinned", { ascending: false })
      .order("updated_at", { ascending: false });
    if (error) {
      toast.error("Failed to load notes");
      setLoading(false);
      return;
    }
    const all = (data as Note[]) || [];
    const active = all.filter((n) => !n.is_deleted);
    const trashed = all.filter((n) => n.is_deleted);
    setNotes(active);
    setTrash(trashed);
    setActiveId((prev) => prev ?? active[0]?.id ?? null);
    setLoading(false);
  };

  const createNote = async (template?: NoteTemplate) => {
    if (!user) return;
    const { data, error } = await supabase
      .from("notes")
      .insert({
        user_id: user.id,
        title: template?.title || "Untitled",
        content: template?.content || "",
      })
      .select()
      .single();
    if (error) { toast.error("Could not create note"); return; }
    const n = data as Note;
    setNotes((prev) => [n, ...prev]);
    setFreshId(n.id);
    window.setTimeout(() => setFreshId((cur) => (cur === n.id ? null : cur)), 900);
    setActiveId(n.id);
    setView("active");
  };


  const prefersReducedMotion = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Soft delete (move to trash)
  const softDelete = async (id: string) => {
    // Let the card slide away before it leaves the list (skipped for reduced motion).
    if (!prefersReducedMotion() && notes.some((n) => n.id === id)) {
      setLeavingIds((prev) => new Set(prev).add(id));
      await new Promise((r) => window.setTimeout(r, 240));
    }
    const { error } = await supabase
      .from("notes")
      .update({ is_deleted: true, deleted_at: new Date().toISOString(), is_public: false })
      .eq("id", id);
    if (error) {
      setLeavingIds((prev) => { const s = new Set(prev); s.delete(id); return s; });
      toast.error("Could not move to trash");
      return;
    }
    setLeavingIds((prev) => { const s = new Set(prev); s.delete(id); return s; });
    const target = notes.find((n) => n.id === id);
    if (!target) return;
    const updated = { ...target, is_deleted: true, deleted_at: new Date().toISOString(), is_public: false };
    const remaining = notes.filter((n) => n.id !== id);
    setNotes(remaining);
    setTrash((prev) => [updated, ...prev]);
    if (activeId === id) setActiveId(remaining[0]?.id ?? null);
    toast.success("Moved to trash", {
      action: { label: "Undo", onClick: () => restoreFromTrash(id) },
    });
  };

  const restoreFromTrash = async (id: string) => {
    const { error } = await supabase
      .from("notes")
      .update({ is_deleted: false, deleted_at: null })
      .eq("id", id);
    if (error) { toast.error("Could not restore"); return; }
    const target = trash.find((n) => n.id === id);
    if (!target) return;
    const restored = { ...target, is_deleted: false, deleted_at: null };
    setTrash((prev) => prev.filter((n) => n.id !== id));
    setNotes((prev) => [restored, ...prev]);
    toast.success("Restored");
  };

  const purgeForever = async (id: string) => {
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) { toast.error("Could not delete"); return; }
    setTrash((prev) => prev.filter((n) => n.id !== id));
    if (activeId === id) setActiveId(null);
    toast.success("Deleted permanently");
  };

  const togglePin = async (n: Note) => {
    const newPinned = !n.pinned;
    setNotes((prev) => prev.map((p) => (p.id === n.id ? { ...p, pinned: newPinned } : p)));
    const { error } = await supabase.from("notes").update({ pinned: newPinned }).eq("id", n.id);
    if (error) {
      toast.error("Could not update pin");
      setNotes((prev) => prev.map((p) => (p.id === n.id ? { ...p, pinned: n.pinned } : p)));
      return;
    }
  };

  const duplicateNote = async (n: Note) => {
    if (!user) return;
    const { data, error } = await supabase
      .from("notes")
      .insert({
        user_id: user.id,
        title: `${n.title || "Untitled"} (copy)`,
        content: n.content,
        color: n.color,
      })
      .select()
      .single();
    if (error) { toast.error("Could not duplicate"); return; }
    setNotes((prev) => [data as Note, ...prev]);
    setActiveId((data as Note).id);
    toast.success("Note duplicated");
  };

  const updateNote = (n: Note) => {
    setNotes((prev) => prev.map((p) => (p.id === n.id ? { ...p, ...n } : p)));
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key === "n" && !e.shiftKey) { e.preventDefault(); createNote(); }
      else if (e.key === "k") { e.preventDefault(); searchRef.current?.focus(); }
      else if (e.key === "/") { e.preventDefault(); setShortcutsOpen(true); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [user]);

  const notebooks = Array.from(new Set(notes.map(n => n.notebook || "Inbox"))).sort();
  const updateWorkspace = async (id: string, patch: WorkspaceFields) => {
    const { data, error } = await supabase.from("notes").update(patch).eq("id", id).select().single();
    if (error) { toast.error("Could not save note settings"); return; }
    updateNote(data as Note);
    toast.success("Note updated");
  };
  useEffect(() => {
    const check = () => notes.forEach(n => {
      const key = `${n.id}:${n.reminder_at}`;
      if (isReminderDue(n.reminder_at) && !notified.current.has(key)) {
        notified.current.add(key);
        toast(n.title, {description: "Note reminder", duration: 10000, action: {label: "Open", onClick: () => {setView("active");setActiveId(n.id);}}});
      }
    });
    check(); const interval = window.setInterval(check, 30000);
    return () => window.clearInterval(interval);
  }, [notes]);
  const list = view === "trash" ? trash : view === "archive" ? notes.filter(n => n.is_archived) : view === "reminders" ? notes.filter(n => n.reminder_at) : notes.filter(n => !n.is_archived);
  const filtered = list
    .filter((n) => {
      if (notebookFilter !== "all" && (n.notebook || "Inbox") !== notebookFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (view === "active" && a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortMode === "alpha") return (a.title || "").localeCompare(b.title || "");
      if (sortMode === "created") return +new Date(b.created_at) - +new Date(a.created_at);
      return +new Date(b.updated_at) - +new Date(a.updated_at);
    });

  const sanitize = (s: string) =>
    (s || "untitled").replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-").slice(0, 60) || "untitled";

  const stripHtml = (html: string) => {
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    return tmp.innerText;
  };

  const exportMarkdown = (n: Note) => {
    const md = `# ${n.title || "Untitled"}\n\n${stripHtml(n.content || "")}\n`;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${sanitize(n.title)}.md`; a.click();
    URL.revokeObjectURL(url);
    toast.success("Markdown downloaded");
  };

  const exportPDF = (n: Note) => {
    const doc = new jsPDF({ unit: "pt", format: "letter" });
    const margin = 56;
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const maxW = pageW - margin * 2;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    const titleLines = doc.splitTextToSize(n.title || "Untitled", maxW);
    doc.text(titleLines, margin, margin);
    let y = margin + titleLines.length * 24 + 12;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    const lines = doc.splitTextToSize(stripHtml(n.content || ""), maxW);
    const lh = 16;
    for (const line of lines) {
      if (y > pageH - margin) { doc.addPage(); y = margin; }
      doc.text(line, margin, y);
      y += lh;
    }
    doc.save(`${sanitize(n.title)}.pdf`);
    toast.success("PDF downloaded");
  };

  // Full backup of every note as a JSON file.
  const exportAll = () => {
    const payload = {
      app: "TOTE NOTEPAD",
      exported_at: new Date().toISOString(),
      notes: [...notes, ...trash].map((n) => ({
        title: n.title, content: n.content, color: n.color, pinned: n.pinned,
        created_at: n.created_at, updated_at: n.updated_at, is_deleted: n.is_deleted,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tote-notepad-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Backed up ${payload.notes.length} notes`);
  };

  // Import notes from a JSON backup or plain .md/.txt files.
  const importFiles = async (files: FileList | null) => {
    if (!files?.length || !user) return;
    const rows: { user_id: string; title: string; content: string }[] = [];
    for (const file of Array.from(files).slice(0, 50)) {
      const text = (await file.text()).slice(0, 200_000);
      if (file.name.endsWith(".json")) {
        try {
          const parsed = JSON.parse(text);
          const items = Array.isArray(parsed) ? parsed : parsed?.notes;
          if (Array.isArray(items)) {
            items.slice(0, 200).forEach((i: any) => {
              rows.push({
                user_id: user.id,
                title: String(i?.title || "Untitled").slice(0, 200),
                content: String(i?.content || "").slice(0, 200_000),
              });
            });
          }
        } catch { toast.error(`${file.name} is not valid JSON`); }
      } else {
        const [first, ...rest] = text.split("\n");
        const title = first.replace(/^#\s*/, "").trim().slice(0, 200) || file.name.replace(/\.[^.]+$/, "");
        const body = rest.join("\n").trim();
        rows.push({
          user_id: user.id,
          title,
          content: body.split("\n").map((l) => `<p>${l.replace(/</g, "&lt;") || "<br>"}</p>`).join(""),
        });
      }
    }
    if (!rows.length) { toast.error("Nothing to import"); return; }
    const { data, error } = await supabase.from("notes").insert(rows).select();
    if (error) { toast.error("Import failed"); return; }
    setNotes((prev) => [...(data as Note[]), ...prev]);
    setView("active");
    setActiveId((data as Note[])[0]?.id ?? null);
    toast.success(`Imported ${rows.length} note${rows.length === 1 ? "" : "s"}`);
  };

  const copyNoteText = async (n: Note) => {
    try {
      await navigator.clipboard.writeText(`${n.title || "Untitled"}\n\n${stripHtml(n.content || "")}`);
      toast.success("Note copied to clipboard");
    } catch { toast.error("Could not copy"); }
  };

  const printNote = (n: Note) => {
    const w = window.open("", "_blank", "width=800,height=900");
    if (!w) { toast.error("Allow pop-ups to print"); return; }
    w.document.write(
      `<html><head><title>${(n.title || "Untitled").replace(/</g, "&lt;")}</title>` +
      `<style>body{font-family:Georgia,serif;max-width:42rem;margin:3rem auto;line-height:1.6;padding:0 1rem}h1{font-size:1.8rem}img{max-width:100%}</style>` +
      `</head><body><h1>${(n.title || "Untitled").replace(/</g, "&lt;")}</h1>${n.content || ""}</body></html>`
    );
    w.document.close();
    w.focus();
    w.print();
  };

  const active = list.find((n) => n.id === activeId);


  const handleSelect = (id: string) => {
    setActiveId(id);
    setSidebarOpen(false);
  };

  const renderSidebar = () => (
    <>
      <div className="p-3 space-y-3">
        <div className="px-1 py-3 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-primary"/> Private workspace <span className="ml-auto h-2 w-2 rounded-full bg-primary"/></div>
        <div className="flex gap-1.5">
          <Button
            onClick={() => { createNote(); setSidebarOpen(false); }}
            className="flex-1"
            
            disabled={view === "trash"}
          >
            <Plus className="h-4 w-4 mr-1.5" /> New note
          </Button>
          <TemplatePicker
            disabled={view === "trash"}
            onPick={(t) => { createNote(t); setSidebarOpen(false); }}
          />
        </div>

        <div className="flex rounded-md border bg-background p-0.5 text-xs">
          <button
            onClick={() => { setView("active"); setActiveId(notes[0]?.id ?? null); }}
            className={`flex-1 py-1 rounded ${view === "active" ? "bg-card font-medium shadow-sm" : "text-muted-foreground"}`}
          >
            Notes ({notes.length})
          </button>
          <button
            onClick={() => { setView("trash"); setActiveId(trash[0]?.id ?? null); }}
            className={`flex-1 py-1 rounded inline-flex items-center justify-center gap-1 ${view === "trash" ? "bg-card font-medium shadow-sm" : "text-muted-foreground"}`}
          >
            <Trash2 className="h-3 w-3" /> Trash ({trash.length})
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {([{key:"board",label:"Board",icon:Columns3},{key:"archive",label:"Archive",icon:Archive},{key:"reminders",label:"Reminders",icon:Bell}] as const).map(item => <Button key={item.key} variant={view === item.key ? "secondary" : "ghost"} size="sm" className="justify-start gap-2 text-xs" onClick={() => {setView(item.key);setActiveId(null);setSidebarOpen(false);}}><item.icon className="h-3.5 w-3.5"/>{item.label}</Button>)}
        </div>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm" className="w-full justify-start gap-2 text-xs"><FolderOpen className="h-3.5 w-3.5"/><span className="truncate">{notebookFilter === "all" ? "All notebooks" : notebookFilter}</span></Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onClick={() => setNotebookFilter("all")}>All notebooks</DropdownMenuItem>{notebooks.map(n => <DropdownMenuItem key={n} onClick={() => setNotebookFilter(n)}>{n}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
        <div className="relative">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes (Ctrl+K)"
            className="pl-9 bg-background"
            maxLength={100}
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {filtered.length} note{filtered.length !== 1 ? "s" : ""}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                <ArrowUpDown className="h-3 w-3" /> Sort
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Sort by</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={sortMode} onValueChange={(v) => setSortMode(v as SortMode)}>
                <DropdownMenuRadioItem value="updated">Last edited</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="created">Date created</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="alpha">Title (A–Z)</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="flex-1 overflow-auto px-2 pb-3">
        {loading ? (
          <div className="space-y-2 px-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="p-3 rounded-lg space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-2 w-1/3" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 px-4">
            {view === "trash" ? (
              <Trash2 className="h-10 w-10 mx-auto text-muted-foreground/50 mb-2" />
            ) : (
              <FileText className="h-10 w-10 mx-auto text-muted-foreground/50 mb-2" />
            )}
            <p className="text-sm text-muted-foreground">
              {view === "trash"
                ? "Trash is empty"
                : list.length === 0 ? "No notes yet. Create your first one!" : "No matches"}
            </p>
          </div>
        ) : (
          filtered.map((n) => (
            <div
              role="button"
              tabIndex={0}
              onKeyDown={e => { if(e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); handleSelect(n.id); } }}
              key={n.id}
              onClick={() => handleSelect(n.id)}
              data-note-id={n.id}
              className={`group note-list-item w-full text-left p-3 rounded-lg mb-1 transition-colors relative ${freshId === n.id ? "note-fresh " : ""}${leavingIds.has(n.id) ? "note-leaving " : ""}${
                activeId === n.id ? "bg-card shadow-[var(--shadow-soft)]" : "hover:bg-card/60"
              }`}
              style={n.color ? { borderLeft: `3px solid ${n.color}` } : undefined}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium text-sm truncate flex items-center gap-1.5" style={{ fontFamily: "Fraunces, serif" }}>
                    {n.pinned && view === "active" && <Pin className="h-3 w-3 text-accent shrink-0 fill-current" />}
                    {n.title || "Untitled"}
                  </h3>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {stripHtml(n.content).slice(0, 60) || "No content"}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1.5 uppercase tracking-wide">
                    {new Date(n.updated_at).toLocaleDateString()}
                    {n.reminder_at && <Bell className="inline h-3 w-3 ml-2 text-primary" />}
                    {n.is_public && <span className="ml-2 text-primary">• Public</span>}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                  {view === "active" ? (
                    <>
                      <span
                        role="button"
                        onClick={(e) => { e.stopPropagation(); togglePin(n); }}
                        className="p-1 rounded hover:bg-accent/10 text-muted-foreground hover:text-foreground cursor-pointer"
                        title={n.pinned ? "Unpin" : "Pin"}
                      >
                        {n.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                      </span>
                      <span
                        role="button"
                        onClick={(e) => { e.stopPropagation(); duplicateNote(n); }}
                        className="p-1 rounded hover:bg-accent/10 text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Duplicate"
                      >
                        <CopyIcon className="h-3.5 w-3.5" />
                      </span>
                      <span
                        role="button"
                        onClick={(e) => { e.stopPropagation(); softDelete(n.id); }}
                        className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive cursor-pointer"
                        title="Move to trash"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </span>
                    </>
                  ) : (
                    <>
                      <span
                        role="button"
                        onClick={(e) => { e.stopPropagation(); restoreFromTrash(n.id); }}
                        className="p-1 rounded hover:bg-accent/10 text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Restore"
                      >
                        <ArchiveRestore className="h-3.5 w-3.5" />
                      </span>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <span
                            role="button"
                            onClick={(e) => e.stopPropagation()}
                            className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive cursor-pointer"
                            title="Delete forever"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </span>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete permanently?</AlertDialogTitle>
                            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => purgeForever(n.id)}>Delete forever</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-background workspace-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.md,.txt,.markdown"
        multiple
        className="hidden"
        onChange={(e) => { importFiles(e.target.files); e.target.value = ""; }}
      />
      <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

      <StatsDialog open={statsOpen} onOpenChange={setStatsOpen} notes={notes} />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        notes={notes.map((n) => ({ id: n.id, title: n.title }))}
        onSelectNote={(id) => { setView("active"); setActiveId(id); }}
        onNewNote={() => createNote()}
        onOpenTrash={() => setView("trash")}
        onOpenStats={() => setStatsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onToggleTheme={toggleTheme}
        onSignOut={signOut}
        theme={theme}
      />

      {/* Top bar */}
      <header className="h-16 shrink-0 border-b flex items-center justify-between px-3 md:px-6 bg-card gap-2">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          {isMobile && (
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-80 flex flex-col bg-secondary/30">
                {renderSidebar()}
              </SheetContent>
            </Sheet>
          )}
          <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center shadow-[var(--shadow-soft)] shrink-0">
            <BookOpen className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-display font-bold text-sm md:text-2xl tracking-wide leading-tight whitespace-normal md:whitespace-nowrap"><span className="text-primary">TOTE</span> NOTEPAD</span>
        </div>
        <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPaletteOpen(true)}
            className="hidden md:inline-flex gap-1.5 text-xs text-muted-foreground"
            title="Command palette (Ctrl+P)"
          >
            <CmdIcon className="h-3.5 w-3.5" /> Quick actions
          </Button>
          <a
            href="https://conake.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border-2 border-foreground/10 hover:border-accent hover:bg-accent/10 transition-colors"
          >
            <ExternalLink className="h-3 w-3" /> Main site
          </a>
          <AIChatDialog notes={notes} />
          {active && view === "active" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="px-2 md:px-3">
                  <Download className="h-4 w-4 md:mr-1.5" />
                  <span className="hidden md:inline">Export</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => exportPDF(active)}>
                  <FileDown className="h-4 w-4 mr-2" /> Download as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => exportMarkdown(active)}>
                  <FileText className="h-4 w-4 mr-2" /> Download as Markdown
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => printNote(active)}>
                  <Printer className="h-4 w-4 mr-2" /> Print note
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => copyNoteText(active)}>
                  <ClipboardCopy className="h-4 w-4 mr-2" /> Copy text
                </DropdownMenuItem>
              </DropdownMenuContent>

            </DropdownMenu>
          )}
          <Button variant="ghost" size="icon" onClick={toggleTheme} className="h-9 w-9" title="Toggle theme">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9" title="Settings">
                <Settings className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="truncate">{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setStatsOpen(true)}>
                <BarChart3 className="h-4 w-4 mr-2" /> View stats
              </DropdownMenuItem>
              <DropdownMenuItem onClick={exportAll}>
                <DatabaseBackup className="h-4 w-4 mr-2" /> Backup all notes (JSON)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4 mr-2" /> Import notes
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => setPaletteOpen(true)}>
                <CmdIcon className="h-4 w-4 mr-2" /> Command palette
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setShortcutsOpen(true)}>
                <Keyboard className="h-4 w-4 mr-2" /> Keyboard shortcuts
              </DropdownMenuItem>
              <DropdownMenuItem onClick={toggleTheme}>
                {theme === "dark" ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
                Toggle {theme === "dark" ? "light" : "dark"} mode
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut}>
                <LogOut className="h-4 w-4 mr-2" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {!isMobile && (
          <aside className="w-72 md:w-80 shrink-0 border-r flex flex-col bg-background">
            {renderSidebar()}
          </aside>
        )}

        {/* Editor */}
        <section className="flex-1 min-w-0 overflow-hidden bg-card">
          {view === "board" ? <ProjectBoard notes={filtered} onSelect={id => {setView("active");handleSelect(id);}} onUpdate={updateWorkspace} /> : active ? (
            view === "trash" ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6">
                <Trash2 className="h-12 w-12 text-muted-foreground/40 mb-3" />
                <h2 className="text-xl font-semibold mb-1">{active.title || "Untitled"}</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  In trash. Will be deleted forever after 30 days.
                </p>
                <div className="flex gap-2">
                  <Button onClick={() => restoreFromTrash(active.id)} variant="default">
                    <Undo2 className="h-4 w-4 mr-1.5" /> Restore
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive">
                        <Trash2 className="h-4 w-4 mr-1.5" /> Delete forever
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete permanently?</AlertDialogTitle>
                        <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => purgeForever(active.id)}>Delete forever</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ) : (
              <NoteEditor key={active.id} note={active} onChange={updateNote} notebooks={notebooks} onWorkspaceUpdate={patch => updateWorkspace(active.id, patch)} />
            )
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <FileText className="h-16 w-16 text-muted-foreground/30 mb-4" />
              <h2 className="text-2xl mb-2">{view === "archive" ? "Your archive" : view === "reminders" ? "Your reminders" : "Room for your next idea"}</h2>
              <p className="text-muted-foreground mb-6">
                {view === "trash" ? "Trash is empty" : "Choose a note or start something new"}
              </p>
              {view === "active" && (
                <Button onClick={() => createNote()} style={{ background: "var(--gradient-accent)" }}>
                  <Plus className="h-4 w-4 mr-1.5" /> New note
                </Button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Notes;
