import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NoteEditor } from "@/components/NoteEditor";
import { AIChatDialog } from "@/components/AIChatDialog";
import { KeyboardShortcutsDialog } from "@/components/KeyboardShortcutsDialog";
import {
  BookOpen, Plus, Search, Trash2, LogOut, FileText, ExternalLink, Download, FileDown,
  Menu, Pin, PinOff, Moon, Sun, Settings, Keyboard, ArrowUpDown,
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

interface Note {
  id: string;
  title: string;
  content: string;
  updated_at: string;
  created_at: string;
  user_id: string;
  pinned: boolean;
}

type SortMode = "updated" | "created" | "alpha";

const Notes = () => {
  const { user, signOut } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>(() => (localStorage.getItem("sortMode") as SortMode) || "updated");
  const isMobile = useIsMobile();
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "TOTE NOTEPAD — Your notes";
    load();
  }, []);

  useEffect(() => { localStorage.setItem("sortMode", sortMode); }, [sortMode]);

  const load = async () => {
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
    setNotes((data as Note[]) || []);
    setActiveId((prev) => prev ?? data?.[0]?.id ?? null);
    setLoading(false);
  };

  const createNote = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("notes")
      .insert({ user_id: user.id, title: "Untitled", content: "" })
      .select()
      .single();
    if (error) {
      toast.error("Could not create note");
      return;
    }
    setNotes((prev) => [data as Note, ...prev]);
    setActiveId(data.id);
  };

  const deleteNote = async (id: string) => {
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) {
      toast.error("Could not delete note");
      return;
    }
    const remaining = notes.filter((n) => n.id !== id);
    setNotes(remaining);
    if (activeId === id) setActiveId(remaining[0]?.id ?? null);
    toast.success("Note deleted");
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
    toast.success(newPinned ? "Pinned" : "Unpinned");
  };

  const updateNote = (n: Note) => {
    setNotes((prev) => prev.map((p) => (p.id === n.id ? { ...p, ...n } : p)));
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key === "n" && !e.shiftKey) {
        e.preventDefault(); createNote();
      } else if (e.key === "k") {
        e.preventDefault(); searchRef.current?.focus();
      } else if (e.key === "/") {
        e.preventDefault(); setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [user]);

  const filtered = notes
    .filter((n) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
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
    a.href = url;
    a.download = `${sanitize(n.title)}.md`;
    a.click();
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

  const active = notes.find((n) => n.id === activeId);

  const handleSelect = (id: string) => {
    setActiveId(id);
    setSidebarOpen(false);
  };

  const renderSidebar = () => (
    <>
      <div className="p-3 space-y-2">
        <Button onClick={() => { createNote(); setSidebarOpen(false); }} className="w-full" style={{ background: "var(--gradient-accent)" }}>
          <Plus className="h-4 w-4 mr-1.5" /> New note
        </Button>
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
            <FileText className="h-10 w-10 mx-auto text-muted-foreground/50 mb-2" />
            <p className="text-sm text-muted-foreground">
              {notes.length === 0 ? "No notes yet. Create your first one!" : "No matches"}
            </p>
          </div>
        ) : (
          filtered.map((n) => (
            <button
              key={n.id}
              onClick={() => handleSelect(n.id)}
              className={`group w-full text-left p-3 rounded-lg mb-1 transition-colors ${
                activeId === n.id ? "bg-card shadow-[var(--shadow-soft)]" : "hover:bg-card/60"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium text-sm truncate flex items-center gap-1.5" style={{ fontFamily: "Fraunces, serif" }}>
                    {n.pinned && <Pin className="h-3 w-3 text-accent shrink-0 fill-current" />}
                    {n.title || "Untitled"}
                  </h3>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {stripHtml(n.content).slice(0, 60) || "No content"}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1.5 uppercase tracking-wide">
                    {new Date(n.updated_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                  <span
                    role="button"
                    onClick={(e) => { e.stopPropagation(); togglePin(n); }}
                    className="p-1 rounded hover:bg-accent/10 text-muted-foreground hover:text-foreground cursor-pointer"
                    title={n.pinned ? "Unpin" : "Pin"}
                  >
                    {n.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                  </span>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <span
                        role="button"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </span>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this note?</AlertDialogTitle>
                        <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => deleteNote(n.id)}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </>
  );

  return (
    <div className="h-screen flex flex-col bg-background">
      <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

      {/* Top bar */}
      <header className="h-16 border-b-2 flex items-center justify-between px-3 md:px-6 bg-card gap-2">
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
          <span className="font-display font-bold text-base md:text-xl tracking-tight truncate">TOTE NOTEPAD</span>
        </div>
        <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
          <a
            href="https://syntaxoverride.base44.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border-2 border-foreground/10 hover:border-accent hover:bg-accent/10 transition-colors"
          >
            <ExternalLink className="h-3 w-3" /> Main site
          </a>
          <AIChatDialog notes={notes} />
          {active && (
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
          <aside className="w-72 md:w-80 border-r flex flex-col bg-secondary/30">
            {renderSidebar()}
          </aside>
        )}

        {/* Editor */}
        <section className="flex-1 overflow-hidden bg-card">
          {active ? (
            <NoteEditor key={active.id} note={active} onChange={updateNote} />
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <FileText className="h-16 w-16 text-muted-foreground/30 mb-4" />
              <h2 className="text-2xl mb-2">No note selected</h2>
              <p className="text-muted-foreground mb-6">Create your first note to get started</p>
              <Button onClick={createNote} style={{ background: "var(--gradient-accent)" }}>
                <Plus className="h-4 w-4 mr-1.5" /> New note
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Notes;
