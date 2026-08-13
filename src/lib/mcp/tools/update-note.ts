import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export default defineTool({
  name: "update_note",
  title: "Update note",
  description: "Update the title and/or body of one of the signed-in user's notes.",
  inputSchema: {
    id: z.string().uuid().describe("The note id."),
    title: z.string().trim().max(200).optional().describe("New title."),
    content: z.string().max(50000).optional().describe("New body as plain text (replaces the existing body)."),
    append: z.boolean().default(false).describe("Append the content to the existing body instead of replacing it."),
  },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  handler: async ({ id, title, content, append }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    if (title === undefined && content === undefined) {
      return { content: [{ type: "text", text: "Provide a title and/or content to update." }], isError: true };
    }
    const supabase = supabaseForUser(ctx);

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (title !== undefined) patch.title = title;
    if (content !== undefined) {
      const html = textToHtml(content);
      if (append) {
        const { data: existing, error: readErr } = await supabase
          .from("notes").select("content").eq("id", id).maybeSingle();
        if (readErr) return { content: [{ type: "text", text: readErr.message }], isError: true };
        if (!existing) return { content: [{ type: "text", text: "Note not found." }], isError: true };
        patch.content = `${existing.content ?? ""}${html}`;
      } else {
        patch.content = html;
      }
    }

    const { data, error } = await supabase
      .from("notes").update(patch).eq("id", id).select("id, title").maybeSingle();

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data) return { content: [{ type: "text", text: "Note not found." }], isError: true };
    return {
      content: [{ type: "text", text: `Updated note "${data.title}" (${data.id}).` }],
      structuredContent: { note: data },
    };
  },
});
