import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ChevronDown, CalendarDays, Users, ListChecks, Target, Lightbulb, FileText } from "lucide-react";

export interface NoteTemplate {
  key: string;
  label: string;
  Icon: typeof FileText;
  title: string;
  content: string;
}

const today = () => new Date().toLocaleDateString(undefined, { dateStyle: "full" });

export const TEMPLATES: NoteTemplate[] = [
  {
    key: "blank",
    label: "Blank note",
    Icon: FileText,
    title: "Untitled",
    content: "",
  },
  {
    key: "daily",
    label: "Daily journal",
    Icon: CalendarDays,
    title: `Journal — ${new Date().toLocaleDateString()}`,
    content:
      `<h2>${today()}</h2><p><strong>How I feel</strong></p><p><br></p>` +
      `<p><strong>Top 3 priorities</strong></p><ul><li>&nbsp;</li><li>&nbsp;</li><li>&nbsp;</li></ul>` +
      `<p><strong>Grateful for</strong></p><p><br></p>`,
  },
  {
    key: "meeting",
    label: "Meeting notes",
    Icon: Users,
    title: "Meeting notes",
    content:
      `<h2>Meeting notes</h2><p><strong>Date:</strong> ${new Date().toLocaleDateString()}<br>` +
      `<strong>Attendees:</strong> <br><strong>Agenda:</strong></p>` +
      `<p><strong>Discussion</strong></p><ul><li>&nbsp;</li></ul>` +
      `<p><strong>Action items</strong></p><ul><li>&nbsp;</li></ul>`,
  },
  {
    key: "todo",
    label: "To-do list",
    Icon: ListChecks,
    title: "To-do list",
    content: `<h2>To-do</h2><ul><li>&nbsp;</li><li>&nbsp;</li><li>&nbsp;</li></ul><p><strong>Done</strong></p><ul><li>&nbsp;</li></ul>`,
  },
  {
    key: "project",
    label: "Project plan",
    Icon: Target,
    title: "Project plan",
    content:
      `<h2>Project plan</h2><p><strong>Goal</strong></p><p><br></p>` +
      `<p><strong>Milestones</strong></p><ul><li>&nbsp;</li></ul>` +
      `<p><strong>Risks</strong></p><ul><li>&nbsp;</li></ul>` +
      `<p><strong>Next steps</strong></p><ul><li>&nbsp;</li></ul>`,
  },
  {
    key: "brainstorm",
    label: "Brainstorm",
    Icon: Lightbulb,
    title: "Brainstorm",
    content: `<h2>Brainstorm</h2><p><strong>Question</strong></p><p><br></p><p><strong>Ideas</strong></p><ul><li>&nbsp;</li><li>&nbsp;</li></ul><p><strong>Best bet</strong></p><p><br></p>`,
  },
];

export const TemplatePicker = ({ onPick, disabled }: { onPick: (t: NoteTemplate) => void; disabled?: boolean }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="outline" size="icon" className="shrink-0" disabled={disabled} title="New from template">
        <ChevronDown className="h-4 w-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-52">
      <DropdownMenuLabel>New from template</DropdownMenuLabel>
      <DropdownMenuSeparator />
      {TEMPLATES.map((t) => (
        <DropdownMenuItem key={t.key} onClick={() => onPick(t)}>
          <t.Icon className="h-4 w-4 mr-2" /> {t.label}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);
