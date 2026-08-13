import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";
import { htmlToText } from "../text";

export default defineTool({
  name: "list_notes",
  title: "List notes",
  description: "List the signed-in user's notes, newest first, with a short content preview.",
  inputSchema: {
    limit: z.number().int().min(1).max(100).default(20).describe("Maximum number of notes to return."),
    include_trashed: z.boolean().default(false).describe("Include notes that are in the trash."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, include_trashed }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("notes")
      .select("id, title, content, pinned, color, is_public, is_deleted, updated_at, created_at")
      .order("updated_at", { ascending: false })
      .limit(limit ?? 20);
    if (!include_trashed) query = query.eq("is_deleted", false);

    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };

    const notes = (data ?? []).map((n) => ({
      id: n.id,
      title: n.title || "Untitled",
      preview: htmlToText(n.content).slice(0, 240),
      pinned: n.pinned,
      trashed: n.is_deleted,
      updated_at: n.updated_at,
    }));

    return {
      content: [{ type: "text", text: notes.length ? JSON.stringify(notes, null, 2) : "No notes found." }],
      structuredContent: { notes },
    };
  },
});
