import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";

const GROQ_MODEL = "llama-3.3-70b-versatile";
const GROQ_DEEP_MODEL = "deepseek-r1-distill-llama-70b";

// OpenRouter free models, ordered roughly by capability. Tried in order on fallback.
const OPENROUTER_FREE_MODELS = [
  "meta-llama/llama-3.3-70b-instruct:free",
  "nousresearch/hermes-3-llama-3.1-405b:free",
  "qwen/qwen3-next-80b-a3b-instruct:free",
  "openai/gpt-oss-120b:free",
  "z-ai/glm-4.5-air:free",
  "nvidia/nemotron-3-super-120b-a12b:free",
  "moonshotai/kimi-k2.6:free",
  "qwen/qwen3-coder:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "openai/gpt-oss-20b:free",
  "nvidia/nemotron-3-nano-30b-a3b:free",
  "nvidia/nemotron-nano-12b-v2-vl:free",
  "nvidia/nemotron-nano-9b-v2:free",
  "cognitivecomputations/dolphin-mistral-24b-venice-edition:free",
  "meta-llama/llama-3.2-3b-instruct:free",
  "liquid/lfm-2.5-1.2b-instruct:free",
];
const OPENROUTER_DEEP_FREE_MODELS = [
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "liquid/lfm-2.5-1.2b-thinking:free",
  ...OPENROUTER_FREE_MODELS,
];

const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Provider = "groq" | "openrouter" | "lovable" | "keyless";

// Keyless, free public endpoint (no API key required) — used as the very last resort.
const KEYLESS_URL = "https://text.pollinations.ai/openai";
const KEYLESS_MODELS = ["openai", "mistral"];

function buildHeaders(provider: Provider, authKey: string): Record<string, string> {
  const base: Record<string, string> = { "Content-Type": "application/json" };
  if (provider === "keyless") return base;
  if (provider === "lovable") {
    base["Lovable-API-Key"] = authKey;
    return base;
  }
  base["Authorization"] = `Bearer ${authKey}`;
  if (provider === "openrouter") {
    base["HTTP-Referer"] = "https://tote-note.lovable.app";
    base["X-Title"] = "TOTE NOTEPAD";
  }
  return base;
}


async function callTextModel(
  endpoint: string,
  authKey: string,
  body: Record<string, unknown>,
  provider: Provider,
) {
  let lastResponse: Response | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: buildHeaders(provider, authKey),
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
  title:
    "You generate concise note titles. Return ONLY the title text — no quotes, no punctuation at the end, max 7 words, Title Case.",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
    const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");
    // No hard requirement for keys anymore: the keyless fallback always exists.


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

    const groqBody: any = {
      model: deep ? GROQ_DEEP_MODEL : GROQ_MODEL,
      messages: chatMessages,
      temperature: 0.7,
    };
    const lovableBody: any = {
      model: deep ? "openai/gpt-5.2" : "google/gemini-3-flash-preview",
      messages: chatMessages,
    };
    if (deep) lovableBody.reasoning_effort = "high";

    type Attempt = { url: string; key: string; body: any; provider: Provider; name: string };
    const attempts: Attempt[] = [];
    if (GROQ_API_KEY) {
      attempts.push({ name: "groq", url: "https://api.groq.com/openai/v1/chat/completions", key: GROQ_API_KEY, body: groqBody, provider: "groq" });
    }
    if (OPENROUTER_API_KEY) {
      const orModels = deep ? OPENROUTER_DEEP_FREE_MODELS : OPENROUTER_FREE_MODELS;
      for (const model of orModels) {
        attempts.push({
          name: `openrouter:${model}`,
          url: "https://openrouter.ai/api/v1/chat/completions",
          key: OPENROUTER_API_KEY,
          body: { model, messages: chatMessages },
          provider: "openrouter",
        });
      }
    }
    if (LOVABLE_API_KEY) {
      attempts.push({ name: "lovable", url: "https://ai.gateway.lovable.dev/v1/chat/completions", key: LOVABLE_API_KEY, body: lovableBody, provider: "lovable" });
    }
    // Final keyless fallback — free, no API key needed.
    for (const model of KEYLESS_MODELS) {
      attempts.push({
        name: `keyless:${model}`,
        url: KEYLESS_URL,
        key: "",
        body: { model, messages: chatMessages },
        provider: "keyless",
      });
    }


    let resp!: Response;
    for (let i = 0; i < attempts.length; i++) {
      const a = attempts[i];
      resp = await callTextModel(a.url, a.key, a.body, a.provider);
      if (resp.ok) break;
      if (i < attempts.length - 1 && (resp.status === 429 || resp.status === 402 || resp.status === 404 || resp.status >= 500)) {
        const errText = await resp.text().catch(() => "");
        console.warn(`${a.name} failed (${resp.status}); falling back. ${errText.slice(0, 200)}`);
        continue;
      }
      break;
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
    return new Response(JSON.stringify({ error: "An internal error occurred" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
});
