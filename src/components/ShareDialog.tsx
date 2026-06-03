import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Copy, Link as LinkIcon, ExternalLink } from "lucide-react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  noteId: string;
  isPublic: boolean;
  shareToken: string | null;
  onUpdate: (patch: { is_public: boolean; share_token: string | null }) => void;
}

const randomToken = () => {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a).map((b) => b.toString(16).padStart(2, "0")).join("");
};

export const ShareDialog = ({ open, onOpenChange, noteId, isPublic, shareToken, onUpdate }: Props) => {
  const [busy, setBusy] = useState(false);
  const url = shareToken ? `${window.location.origin}/share/${shareToken}` : "";

  const toggle = async (next: boolean) => {
    setBusy(true);
    const token = next ? (shareToken || randomToken()) : shareToken;
    const { error } = await supabase
      .from("notes")
      .update({ is_public: next, share_token: token })
      .eq("id", noteId);
    setBusy(false);
    if (error) { toast.error("Could not update sharing"); return; }
    onUpdate({ is_public: next, share_token: token ?? null });
    toast.success(next ? "Public link enabled" : "Public link disabled");
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><LinkIcon className="h-4 w-4" /> Share note</DialogTitle>
          <DialogDescription>Anyone with the link can read this note. They cannot edit it.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Public link</p>
            <p className="text-xs text-muted-foreground">Read-only access</p>
          </div>
          <Switch checked={isPublic} disabled={busy} onCheckedChange={toggle} />
        </div>
        {isPublic && url && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input value={url} readOnly className="text-xs" />
              <Button type="button" variant="outline" size="icon" onClick={copy}><Copy className="h-4 w-4" /></Button>
              <Button type="button" variant="outline" size="icon" asChild>
                <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a>
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
