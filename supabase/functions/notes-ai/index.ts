import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "meta-llama/llama-3.3-70b-instruct:free";
const DEEP_MODEL = "deepseek/deepseek-r1-0528:free";
const IMAGE_MODEL = "google/gemini-2.5-flash-image";

const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function callTextModel(
  endpoint: string,
  authKey: string,
  body: Record<string, unknown>,
  useOpenRouter: boolean,
) {
  let lastResponse: Response | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(useOpenRouter
          ? {
              Authorization: `Bearer ${authKey}`,
              "HTTP-Referer": "https://tote-note.lovable.app",
              "X-Title": "TOTE NOTEPAD",
            }
          : {
              "Lovable-API-Key": authKey,
            }),
      },
      body: JSON.stringify(body),
    });

    if (resp.status !== 429) return resp;

    lastResponse = resp;
    if (attempt === 0) {
      await sleep(1200);
    }
  }

  return lastResponse!;
}

const SYSTEM_PROMPTS: Record<string, string> = {
  summarize:
    "You summarize personal notes. Return a concise 3-5 bullet summary in markdown. No preamble.",
  improve:
    "You are an expert editor. Rewrite the note for clarity, grammar, and flow while preserving the author's voice and meaning. Return only the rewritten text — no commentary.",
  continue:
    "You continue writing personal notes in the same voice and style. Return only the new text to append (no repetition of existing content, no preamble).",
  chat:
    "You are a helpful assistant that answers questions about the user's personal notes. Be concise, cite note titles when relevant, and use markdown.",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: jsonHeaders,
      });
    }
    const supabaseAuth = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: claimsData, error: authError } = await supabaseAuth.auth.getClaims(
      authHeader.replace("Bearer ", "")
    );
    if (authError || !claimsData?.claims) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: jsonHeaders,
      });
    }

    // Limit raw body size (~64KB)
    const rawBody = await req.text();
    if (rawBody.length > 64_000) {
        return new Response(JSON.stringify({ error: "Payload too large" }), {
          status: 413, headers: jsonHeaders,
      });
    }
    const { action, content, title, notes, messages, prompt, deep } = JSON.parse(rawBody);
    if (!action || (!SYSTEM_PROMPTS[action] && action !== "image")) {
      return new Response(JSON.stringify({ error: "Invalid action" }), {
        status: 400,
        headers: jsonHeaders,
      });
    }

    // Image generation branch
    if (action === "image") {
      const imgPrompt = (prompt || "").toString().trim().slice(0, 2000);
      if (!imgPrompt) {
        return new Response(JSON.stringify({ error: "Missing image prompt" }), {
          status: 400, headers: jsonHeaders,
        });
      }
      if (!OPENROUTER_API_KEY) {
          return new Response(JSON.stringify({ error: "Image generation unavailable on free models." }), {
           status: 503, headers: jsonHeaders,
        });
      }
      const imgResp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://tote-note.lovable.app",
          "X-Title": "TOTE NOTEPAD",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash-image-preview",
          messages: [{ role: "user", content: imgPrompt }],
          modalities: ["image", "text"],
        }),
      });
      if (!imgResp.ok) {
        if (imgResp.status === 429) return new Response(JSON.stringify({ error: "Rate limit exceeded. Try again shortly." }), { status: 429, headers: jsonHeaders });
        if (imgResp.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted. Add funds in Lovable workspace settings." }), { status: 402, headers: jsonHeaders });
        const t = await imgResp.text();
        console.error("Image gen error", imgResp.status, t);
        return new Response(JSON.stringify({ error: "Image generation failed" }), { status: 500, headers: jsonHeaders });
      }
      const imgData = await imgResp.json();
      const imageUrl = imgData.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      if (!imageUrl) {
        return new Response(JSON.stringify({ error: "No image returned" }), { status: 500, headers: jsonHeaders });
      }
      return new Response(JSON.stringify({ imageUrl }), {
        headers: jsonHeaders,
      });
    }

    let chatMessages: { role: string; content: string }[] = [
      { role: "system", content: SYSTEM_PROMPTS[action] },
    ];

    if (action === "chat") {
      const context = (Array.isArray(notes) ? notes : [])
        .slice(0, 30)
        .map((n: any) => `### ${String(n.title || "Untitled").slice(0, 200)}\n${String(n.content || "").slice(0, 2000)}`)
        .join("\n\n---\n\n");
      chatMessages.push({
        role: "system",
        content: `User's notes:\n\n${context || "(no notes)"}`,
      });
      const safeMessages = (Array.isArray(messages) ? messages : [])
        .slice(-30)
        .map((m: any) => ({
          role: m?.role === "assistant" ? "assistant" : "user",
          content: String(m?.content ?? "").slice(0, 4000),
        }));
      chatMessages.push(...safeMessages);
    } else {
      const text = `Title: ${String(title || "Untitled").slice(0, 200)}\n\n${String(content || "")}`.slice(0, 12000);
      chatMessages.push({ role: "user", content: text });
    }

    const openRouterBody: any = {
      model: deep ? DEEP_MODEL : MODEL,
      messages: chatMessages,
    };
    const lovableBody: any = {
      model: deep ? "openai/gpt-5.2" : "google/gemini-3-flash-preview",
      messages: chatMessages,
    };
    if (deep) lovableBody.reasoning_effort = "high";

    let resp: Response;
    if (OPENROUTER_API_KEY) {
      resp = await callTextModel(
        "https://openrouter.ai/api/v1/chat/completions",
        OPENROUTER_API_KEY,
        openRouterBody,
        true,
      );

      if (resp.status === 429) {
        console.warn("OpenRouter rate-limited; falling back to Lovable AI gateway");
        resp = await callTextModel(
          "https://ai.gateway.lovable.dev/v1/chat/completions",
          LOVABLE_API_KEY,
          lovableBody,
          false,
        );
      }
    } else {
      resp = await callTextModel(
        "https://ai.gateway.lovable.dev/v1/chat/completions",
        LOVABLE_API_KEY,
        lovableBody,
        false,
      );
    }

    if (!resp.ok) {
      if (resp.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Try again shortly." }), {
          status: 429,
          headers: jsonHeaders,
        });
      }
      if (resp.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Add funds in Lovable workspace settings." }), {
          status: 402,
          headers: jsonHeaders,
        });
      }
      const t = await resp.text();
      console.error("AI gateway error", resp.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
          headers: jsonHeaders,
      });
    }

    const data = await resp.json();
    const text: string = data.choices?.[0]?.message?.content ?? "";

    return new Response(JSON.stringify({ text }), {
      headers: jsonHeaders,
    });
  } catch (e) {
    console.error("notes-ai error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
});
