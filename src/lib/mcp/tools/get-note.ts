import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";
import { htmlToText } from "../text";

export default defineTool({
  name: "get_note",
  title: "Get note",
  description: "Read the full content of one of the signed-in user's notes by its id.",
  inputSchema: { id: z.string().uuid().describe("The note id.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("notes")
      .select("id, title, content, pinned, color, is_public, is_deleted, created_at, updated_at")
      .eq("id", id)
      .maybeSingle();

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data) return { content: [{ type: "text", text: "Note not found." }], isError: true };

    const note = {
      id: data.id,
      title: data.title || "Untitled",
      text: htmlToText(data.content),
      pinned: data.pinned,
      trashed: data.is_deleted,
      is_public: data.is_public,
      created_at: data.created_at,
      updated_at: data.updated_at,
    };

    return {
      content: [{ type: "text", text: `# ${note.title}\n\n${note.text}` }],
      structuredContent: { note },
    };
  },
});
