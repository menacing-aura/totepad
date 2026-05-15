import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Sparkles, Send, Loader2, Trash2, History, Plus, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";

interface Note { id: string; title: string; content: string }
interface Msg { role: "user" | "assistant"; content: string }
interface Conversation {
  id: string;
  title: string;
  messages: Msg[];
  updated_at: string;
}

export const AIChatDialog = ({ notes }: { notes: Note[] }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [history, setHistory] = useState<Conversation[]>([]);

  const loadHistory = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("ai_conversations")
      .select("id, title, messages, updated_at")
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) return;
    setHistory((data || []) as unknown as Conversation[]);
  };

  useEffect(() => { if (open) loadHistory(); }, [open, user]);

  const persist = async (next: Msg[], idOverride?: string | null) => {
    if (!user) return;
    const id = idOverride !== undefined ? idOverride : convId;
    const title = (next.find((m) => m.role === "user")?.content || "New chat").slice(0, 80);
    if (id) {
      await supabase.from("ai_conversations")
        .update({ messages: next as any, title })
        .eq("id", id);
    } else {
      const { data, error } = await supabase.from("ai_conversations")
        .insert({ user_id: user.id, title, messages: next as any })
        .select("id")
        .single();
      if (!error && data) setConvId(data.id);
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("notes-ai", {
        body: {
          action: "chat",
          notes: notes.map((n) => ({ title: n.title, content: n.content })),
          messages: next,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const finalMsgs = [...next, { role: "assistant" as const, content: data.text || "" }];
      setMessages(finalMsgs);
      await persist(finalMsgs);
    } catch (e: any) {
      toast.error(e.message || "AI request failed");
      setMessages(next);
    } finally {
      setLoading(false);
    }
  };

  const newChat = () => {
    setMessages([]);
    setConvId(null);
    setInput("");
  };

  const clearChat = async () => {
    if (convId) {
      await supabase.from("ai_conversations").delete().eq("id", convId);
      await loadHistory();
    }
    newChat();
    toast.success("Conversation cleared");
  };

  const openConversation = (c: Conversation) => {
    setConvId(c.id);
    setMessages(c.messages || []);
  };

  const deleteConversation = async (id: string) => {
    await supabase.from("ai_conversations").delete().eq("id", id);
    if (id === convId) newChat();
    await loadHistory();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Sparkles className="h-4 w-4 mr-1.5" /> Chat
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2 pr-6">
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent-foreground" /> Chat with your notes
            </span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={newChat} title="New chat">
                <Plus className="h-4 w-4" />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" title="History">
                    <History className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72 max-h-80 overflow-auto">
                  <DropdownMenuLabel>Recent conversations</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {history.length === 0 && (
                    <div className="px-2 py-6 text-xs text-muted-foreground text-center">
                      No past chats yet
                    </div>
                  )}
                  {history.map((c) => (
                    <DropdownMenuItem
                      key={c.id}
                      onSelect={(e) => { e.preventDefault(); openConversation(c); }}
                      className="flex items-start gap-2 group"
                    >
                      <MessageSquare className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm truncate">{c.title || "Untitled"}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {new Date(c.updated_at).toLocaleString()}
                        </div>
                      </div>
                      <span
                        role="button"
                        onClick={(e) => { e.stopPropagation(); deleteConversation(c.id); }}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm" title="Clear conversation" disabled={messages.length === 0}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Clear this conversation?</AlertDialogTitle>
                    <AlertDialogDescription>
                      The current chat will be permanently deleted.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={clearChat}>Clear</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-auto space-y-3 py-2">
          {messages.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-12">
              Ask anything about your {notes.length} note{notes.length === 1 ? "" : "s"}.
            </p>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={`rounded-lg px-3 py-2 text-sm ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground ml-12"
                  : "bg-secondary mr-12"
              }`}
            >
              <div className="prose prose-sm max-w-none dark:prose-invert">
                <ReactMarkdown>{m.content}</ReactMarkdown>
              </div>
            </div>
          ))}
          {loading && (
            <div className="bg-secondary rounded-lg px-3 py-2 mr-12 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" /> Thinking…
            </div>
          )}
        </div>
        <div className="flex gap-2 pt-2 border-t">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask about your notes…"
            disabled={loading}
          />
          <Button onClick={send} disabled={loading || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
