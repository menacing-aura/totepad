import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listNotes from "./tools/list-notes";
import searchNotes from "./tools/search-notes";
import getNote from "./tools/get-note";
import createNote from "./tools/create-note";
import updateNote from "./tools/update-note";
import deleteNote from "./tools/delete-note";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "tote-pad-sanctuary",
  title: "Tote Pad Sanctuary",
  version: "0.1.0",
  instructions:
    "Tools for TOTE NOTEPAD, a private notes app. Use `list_notes` or `search_notes` to find notes, `get_note` to read one in full, and `create_note` / `update_note` / `delete_note` to write. All tools act as the signed-in user and only touch that user's notes.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listNotes, searchNotes, getNote, createNote, updateNote, deleteNote],
});
