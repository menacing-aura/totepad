import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";
import { htmlToText } from "../text";

export default defineTool({
  name: "search_notes",
  title: "Search notes",
  description: "Search the signed-in user's notes by text in the title or content.",
  inputSchema: {
    query: z.string().trim().min(1).max(200).describe("Text to search for."),
    limit: z.number().int().min(1).max(50).default(10).describe("Maximum number of matches to return."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ query, limit }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const escaped = query.replace(/[%,()]/g, " ").trim();
    const { data, error } = await supabase
      .from("notes")
      .select("id, title, content, updated_at")
      .eq("is_deleted", false)
      .or(`title.ilike.%${escaped}%,content.ilike.%${escaped}%`)
      .order("updated_at", { ascending: false })
      .limit(limit ?? 10);

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };

    const results = (data ?? []).map((n) => ({
      id: n.id,
      title: n.title || "Untitled",
      preview: htmlToText(n.content).slice(0, 300),
      updated_at: n.updated_at,
    }));

    return {
      content: [{ type: "text", text: results.length ? JSON.stringify(results, null, 2) : `No notes matched "${query}".` }],
      structuredContent: { results },
    };
  },
});
