import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Keyboard } from "lucide-react";

const SHORTCUTS = [
  { keys: "Ctrl/⌘ + N", desc: "Create new note" },
  { keys: "Ctrl/⌘ + K", desc: "Focus search" },
  { keys: "Ctrl/⌘ + P", desc: "Open command palette" },
  { keys: "Ctrl/⌘ + B", desc: "Bold" },
  { keys: "Ctrl/⌘ + I", desc: "Italic" },
  { keys: "Ctrl/⌘ + U", desc: "Underline" },
  { keys: "Ctrl/⌘ + Z", desc: "Undo" },
  { keys: "Ctrl/⌘ + Shift + Z", desc: "Redo" },
  { keys: "Ctrl/⌘ + /", desc: "Show this dialog" },
];

interface Props { open: boolean; onOpenChange: (o: boolean) => void; trigger?: boolean }

export const KeyboardShortcutsDialog = ({ open, onOpenChange, trigger }: Props) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    {trigger && (
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5">
          <Keyboard className="h-4 w-4" /> Shortcuts
        </Button>
      </DialogTrigger>
    )}
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
      </DialogHeader>
      <div className="space-y-2">
        {SHORTCUTS.map((s) => (
          <div key={s.keys} className="flex items-center justify-between text-sm py-1.5 border-b last:border-0">
            <span className="text-muted-foreground">{s.desc}</span>
            <kbd className="px-2 py-1 text-xs rounded bg-secondary border font-mono">{s.keys}</kbd>
          </div>
        ))}
      </div>
    </DialogContent>
  </Dialog>
);
