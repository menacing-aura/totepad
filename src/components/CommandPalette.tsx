import { useEffect } from "react";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from "@/components/ui/command";
import { FileText, Plus, Trash2, BarChart3, Keyboard, Moon, Sun, LogOut } from "lucide-react";

interface NoteLite { id: string; title: string }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  notes: NoteLite[];
  onSelectNote: (id: string) => void;
  onNewNote: () => void;
  onOpenTrash: () => void;
  onOpenStats: () => void;
  onOpenShortcuts: () => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
  theme: "light" | "dark";
}

export const CommandPalette = (p: Props) => {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        p.onOpenChange(!p.open);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [p.open]);

  const run = (fn: () => void) => { p.onOpenChange(false); fn(); };

  return (
    <CommandDialog open={p.open} onOpenChange={p.onOpenChange}>
      <CommandInput placeholder="Type a command or search a note..." />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => run(p.onNewNote)}>
            <Plus className="h-4 w-4 mr-2" /> New note
          </CommandItem>
          <CommandItem onSelect={() => run(p.onOpenTrash)}>
            <Trash2 className="h-4 w-4 mr-2" /> Open Trash
          </CommandItem>
          <CommandItem onSelect={() => run(p.onOpenStats)}>
            <BarChart3 className="h-4 w-4 mr-2" /> Show stats
          </CommandItem>
          <CommandItem onSelect={() => run(p.onToggleTheme)}>
            {p.theme === "dark" ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
            Toggle theme
          </CommandItem>
          <CommandItem onSelect={() => run(p.onOpenShortcuts)}>
            <Keyboard className="h-4 w-4 mr-2" /> Keyboard shortcuts
          </CommandItem>
          <CommandItem onSelect={() => run(p.onSignOut)}>
            <LogOut className="h-4 w-4 mr-2" /> Sign out
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Notes">
          {p.notes.slice(0, 50).map((n) => (
            <CommandItem key={n.id} value={n.title + " " + n.id} onSelect={() => run(() => p.onSelectNote(n.id))}>
              <FileText className="h-4 w-4 mr-2" />
              {n.title || "Untitled"}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};
