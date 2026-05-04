import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";

interface Note {
  id: string;
  title: string;
  content: string;
  updated_at: string;
}

interface Props {
  note: Note;
  onChange: (n: Note) => void;
}

export const NoteEditor = ({ note, onChange }: Props) => {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const timer = useRef<number | null>(null);
  const skipNext = useRef(true);

  useEffect(() => {
    setTitle(note.title);
    setContent(note.content);
    skipNext.current = true;
  }, [note.id]);

  useEffect(() => {
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    if (timer.current) window.clearTimeout(timer.current);
    setSaving("saving");
    timer.current = window.setTimeout(async () => {
      const { data, error } = await supabase
        .from("notes")
        .update({ title: title.trim().slice(0, 200) || "Untitled", content })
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
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, content]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-6 md:px-10 py-4 border-b">
        <span className="text-xs text-muted-foreground">
          Edited {new Date(note.updated_at).toLocaleString()}
        </span>
        <span className="text-xs text-muted-foreground flex items-center gap-1.5">
          {saving === "saving" && (<><Loader2 className="h-3 w-3 animate-spin" /> Saving…</>)}
          {saving === "saved" && (<><Check className="h-3 w-3" /> Saved</>)}
        </span>
      </div>
      <div className="flex-1 overflow-auto px-6 md:px-10 py-8">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Untitled"
          maxLength={200}
          className="border-0 px-0 text-3xl md:text-4xl font-semibold focus-visible:ring-0 shadow-none mb-6 h-auto"
          style={{ fontFamily: "Fraunces, serif" }}
        />
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Start writing…"
          className="border-0 px-0 resize-none focus-visible:ring-0 shadow-none min-h-[60vh] text-base leading-8 paper-lines"
        />
      </div>
    </div>
  );
};
