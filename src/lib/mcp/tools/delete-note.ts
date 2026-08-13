import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "delete_note",
  title: "Delete note",
  description: "Move one of the signed-in user's notes to the trash, or permanently delete it.",
  inputSchema: {
    id: z.string().uuid().describe("The note id."),
    permanent: z.boolean().default(false).describe("Permanently delete instead of moving to the trash."),
  },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async ({ id, permanent }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);

    if (permanent) {
      const { error } = await supabase.from("notes").delete().eq("id", id);
      if (error) return { content: [{ type: "text", text: error.message }], isError: true };
      return { content: [{ type: "text", text: `Permanently deleted note ${id}.` }] };
    }

    const { data, error } = await supabase
      .from("notes")
      .update({ is_deleted: true, deleted_at: new Date().toISOString() })
      .eq("id", id)
      .select("id, title")
      .maybeSingle();

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data) return { content: [{ type: "text", text: "Note not found." }], isError: true };
    return { content: [{ type: "text", text: `Moved "${data.title}" to the trash.` }] };
  },
});
