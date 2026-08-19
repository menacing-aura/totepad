import { useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BarChart3, FileText, Hash, Clock, Pin, Flame, CalendarDays } from "lucide-react";

interface Note { id: string; title: string; content: string; pinned: boolean; created_at: string; updated_at?: string }

const stripHtml = (html: string) => {
  if (typeof document === "undefined") return html;
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return tmp.innerText;
};

const wordsIn = (s: string) => s.trim() ? s.trim().split(/\s+/).length : 0;
const dayKey = (d: string | Date) => new Date(d).toISOString().slice(0, 10);

export const StatsDialog = ({
  open, onOpenChange, notes,
}: { open: boolean; onOpenChange: (o: boolean) => void; notes: Note[] }) => {
  const stats = useMemo(() => {
    const totalWords = notes.reduce((acc, n) => acc + wordsIn(stripHtml(n.content)), 0);
    const longest = [...notes].sort((a, b) => wordsIn(stripHtml(b.content)) - wordsIn(stripHtml(a.content)))[0];
    const oldest = [...notes].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))[0];
    const pinned = notes.filter((n) => n.pinned).length;

    // Writing streak: consecutive days (ending today or yesterday) with any note activity.
    const days = new Set<string>();
    notes.forEach((n) => {
      days.add(dayKey(n.created_at));
      if (n.updated_at) days.add(dayKey(n.updated_at));
    });
    let streak = 0;
    const cursor = new Date();
    if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (days.has(dayKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const weekAgo = Date.now() - 7 * 86400000;
    const thisWeek = notes.filter((n) => +new Date(n.updated_at || n.created_at) >= weekAgo).length;

    return {
      total: notes.length,
      totalWords,
      avgWords: notes.length ? Math.round(totalWords / notes.length) : 0,
      readMinutes: Math.max(1, Math.round(totalWords / 200)),
      pinned,
      streak,
      thisWeek,
      activeDays: days.size,
      longest: longest ? { title: longest.title || "Untitled", words: wordsIn(stripHtml(longest.content)) } : null,
      oldestDate: oldest ? new Date(oldest.created_at).toLocaleDateString() : "—",
    };
  }, [notes]);

  const tiles = [
    { label: "Writing streak", value: `${stats.streak} day${stats.streak === 1 ? "" : "s"}`, Icon: Flame },
    { label: "Edited this week", value: stats.thisWeek, Icon: CalendarDays },
    { label: "Active days", value: stats.activeDays, Icon: CalendarDays },
    { label: "Total notes", value: stats.total, Icon: FileText },
    { label: "Pinned", value: stats.pinned, Icon: Pin },
    { label: "Words written", value: stats.totalWords.toLocaleString(), Icon: Hash },
    { label: "Avg words/note", value: stats.avgWords, Icon: Hash },
    { label: "Total reading", value: `${stats.readMinutes} min`, Icon: Clock },
    { label: "Since", value: stats.oldestDate, Icon: Clock },
  ];


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" /> Your stats
          </DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-lg border bg-secondary/30 p-3">
              <t.Icon className="h-4 w-4 text-muted-foreground mb-2" />
              <div className="text-lg font-semibold">{t.value}</div>
              <div className="text-xs text-muted-foreground">{t.label}</div>
            </div>
          ))}
        </div>
        {stats.longest && (
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground mb-1">Longest note</p>
            <p className="text-sm font-medium truncate">{stats.longest.title}</p>
            <p className="text-xs text-muted-foreground">{stats.longest.words} words</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
