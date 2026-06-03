import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Tag as TagIcon, Plus, X } from "lucide-react";
import { toast } from "sonner";

export interface Tag {
  id: string;
  name: string;
  color: string;
}

interface Props {
  noteId: string;
  userId: string;
}

const PALETTE = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899", "#94a3b8"];

export const TagPicker = ({ noteId, userId }: Props) => {
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[3]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [t, nt] = await Promise.all([
      supabase.from("tags").select("*").order("name"),
      supabase.from("note_tags").select("tag_id").eq("note_id", noteId),
    ]);
    setAllTags((t.data as Tag[]) || []);
    setSelected(new Set((nt.data || []).map((r: { tag_id: string }) => r.tag_id)));
  };

  useEffect(() => { load(); }, [noteId]);

  const toggleTag = async (tag: Tag) => {
    const isOn = selected.has(tag.id);
    const next = new Set(selected);
    if (isOn) {
      next.delete(tag.id);
      setSelected(next);
      await supabase.from("note_tags").delete().eq("note_id", noteId).eq("tag_id", tag.id);
    } else {
      next.add(tag.id);
      setSelected(next);
      await supabase.from("note_tags").insert({ note_id: noteId, tag_id: tag.id, user_id: userId });
    }
  };

  const createTag = async () => {
    const trimmed = name.trim().slice(0, 30);
    if (!trimmed) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("tags")
      .insert({ user_id: userId, name: trimmed, color })
      .select()
      .single();
    setLoading(false);
    if (error) {
      toast.error(error.message.includes("duplicate") ? "Tag already exists" : "Could not create tag");
      return;
    }
    setName("");
    const tag = data as Tag;
    setAllTags((prev) => [...prev, tag].sort((a, b) => a.name.localeCompare(b.name)));
    await toggleTag(tag);
  };

  const selectedTags = allTags.filter((t) => selected.has(t.id));

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {selectedTags.map((t) => (
        <Badge
          key={t.id}
          variant="outline"
          className="gap-1 cursor-pointer hover:bg-muted"
          style={{ borderColor: t.color, color: t.color }}
          onClick={() => toggleTag(t)}
        >
          {t.name}
          <X className="h-3 w-3" />
        </Badge>
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="h-6 px-2 text-xs gap-1 text-muted-foreground">
            <TagIcon className="h-3 w-3" /> {selectedTags.length === 0 ? "Add tag" : "Edit"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-3 space-y-3" align="start">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Your tags</p>
            <div className="flex flex-wrap gap-1">
              {allTags.length === 0 && <p className="text-xs text-muted-foreground">No tags yet</p>}
              {allTags.map((t) => (
                <Badge
                  key={t.id}
                  variant={selected.has(t.id) ? "default" : "outline"}
                  className="cursor-pointer"
                  style={selected.has(t.id)
                    ? { background: t.color, borderColor: t.color, color: "#fff" }
                    : { borderColor: t.color, color: t.color }}
                  onClick={() => toggleTag(t)}
                >
                  {t.name}
                </Badge>
              ))}
            </div>
          </div>
          <div className="space-y-1.5 border-t pt-3">
            <p className="text-xs font-medium text-muted-foreground">New tag</p>
            <div className="flex gap-1">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") createTag(); }}
                placeholder="Name"
                className="h-8 text-xs"
                maxLength={30}
              />
              <Button size="sm" className="h-8 px-2" onClick={createTag} disabled={loading || !name.trim()}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex gap-1">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-5 w-5 rounded-full border-2 ${color === c ? "border-foreground" : "border-transparent"}`}
                  style={{ background: c }}
                  aria-label={`Pick color ${c}`}
                />
              ))}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};
