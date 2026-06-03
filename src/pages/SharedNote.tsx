import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { BookOpen, ArrowLeft } from "lucide-react";

interface PublicNote {
  id: string;
  title: string;
  content: string;
  updated_at: string;
  color: string | null;
}

const SharedNote = () => {
  const { token } = useParams<{ token: string }>();
  const [note, setNote] = useState<PublicNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    document.title = "Shared note — TOTE NOTEPAD";
    (async () => {
      const { data, error } = await supabase
        .from("notes")
        .select("id, title, content, updated_at, color")
        .eq("share_token", token)
        .eq("is_public", true)
        .eq("is_deleted", false)
        .maybeSingle();
      if (error || !data) {
        setError("This note is not available.");
      } else {
        setNote(data as PublicNote);
        document.title = `${data.title || "Untitled"} — TOTE NOTEPAD`;
      }
      setLoading(false);
    })();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-center px-6">
        <h1 className="text-2xl font-semibold mb-2">Note not found</h1>
        <p className="text-muted-foreground mb-6">{error}</p>
        <Link to="/" className="text-sm underline text-primary">Go home</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background" style={note.color ? { borderTop: `4px solid ${note.color}` } : undefined}>
      <header className="h-14 border-b flex items-center justify-between px-6 bg-card">
        <Link to="/" className="flex items-center gap-2 text-sm font-medium">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
            <BookOpen className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-display font-bold">TOTE NOTEPAD</span>
        </Link>
        <Link to="/" className="text-xs text-muted-foreground inline-flex items-center gap-1 hover:text-foreground">
          <ArrowLeft className="h-3 w-3" /> Back
        </Link>
      </header>
      <main className="max-w-3xl mx-auto px-4 md:px-8 py-10">
        <h1 className="text-3xl md:text-4xl font-semibold mb-2" style={{ fontFamily: "Fraunces, serif" }}>
          {note.title || "Untitled"}
        </h1>
        <p className="text-xs text-muted-foreground mb-8 uppercase tracking-wider">
          Updated {new Date(note.updated_at).toLocaleDateString()}
        </p>
        <article
          className="prose prose-sm md:prose-base max-w-none leading-8"
          dangerouslySetInnerHTML={{ __html: note.content || "<p>(empty)</p>" }}
        />
      </main>
    </div>
  );
};

export default SharedNote;
