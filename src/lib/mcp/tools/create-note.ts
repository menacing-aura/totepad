import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br>").replace(/</g, "&lt;").replace(/&lt;br&gt;/g, "<br>")}</p>`)
    .join("");
}

export default defineTool({
  name: "create_note",
  title: "Create note",
  description: "Create a new note for the signed-in user.",
  inputSchema: {
    title: z.string().trim().max(200).default("Untitled").describe("Note title."),
    content: z.string().max(50000).default("").describe("Note body as plain text."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ title, content }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("notes")
      .insert({
        user_id: ctx.getUserId(),
        title: title || "Untitled",
        content: content ? textToHtml(content) : "",
      })
      .select("id, title")
      .single();

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: `Created note "${data.title}" (${data.id}).` }],
      structuredContent: { note: data },
    };
  },
});
