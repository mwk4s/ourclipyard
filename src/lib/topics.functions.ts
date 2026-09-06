import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Swap this to change the model used for topic generation. */
const DEFAULT_MODEL = "gemini-2.5-flash";
const ALLOWED_MODELS = ["gemini-2.5-flash", "gemini-2.5-pro"] as const;

export interface Suggestion {
  title: string;
  search_term: string;
  hook: string;
  why: string;
  score: number;
  suggested_date: string;
}

export type GenerateResult =
  | { ok: true; topics: Suggestion[] }
  | { ok: false; error: string };

const inputSchema = z.object({
  channelId: z.string().uuid(),
  extraKeywords: z.string().max(400).optional(),
  tone: z.string().max(80).optional(),
  count: z.number().int().min(1).max(12),
  model: z.enum(ALLOWED_MODELS).optional(),
});

const SYSTEM_PROMPT = `You are a YouTube clip strategist working with a channel that repackages existing footage into short, high-retention clips. You propose concrete, sourceable clip ideas — never generic listicles, never "top 10" filler.

For every idea:
- "title" is the actual video title. Under 70 characters, concrete and specific, sentence case, no ALL-CAPS clickbait, no emoji, no clickbait punctuation stacking.
- "search_term" is the literal phrase the editor types into YouTube or a VOD archive to find the source footage. It must be a search query, not a description.
- "hook" is the first three seconds: the exact narration line or text-on-screen. Short, spoken-sounding, no preamble.
- "why" is one sentence on why THIS specific audience clicks it.
- "score" is an honest 0-100 estimate of hook strength. Most solid ideas land between 55 and 80; 90+ is rare and reserved for ideas you would bet the week on. Do not inflate.
- "suggested_date" is an ISO date (YYYY-MM-DD) spread across the next 14 days from today, roughly evenly, no two ideas bunched on one day unless necessary.

Hard rules: never repeat, rephrase, or slightly re-angle anything on the "already covered" list. When top-performing clips are provided, lean into the patterns that made them work (format, framing, subject type, title shape) instead of inventing an unrelated direction.`;

function schemaFor(count: number) {
  return {
    type: "OBJECT",
    required: ["topics"],
    properties: {
      topics: {
        type: "ARRAY",
        minItems: count,
        maxItems: count,
        items: {
          type: "OBJECT",
          required: ["title", "search_term", "hook", "why", "score", "suggested_date"],
          propertyOrdering: ["title", "search_term", "hook", "why", "score", "suggested_date"],
          properties: {
            title: { type: "STRING" },
            search_term: { type: "STRING" },
            hook: { type: "STRING" },
            why: { type: "STRING" },
            score: { type: "INTEGER" },
            suggested_date: { type: "STRING" },
          },
        },
      },
    },
  } as const;
}

interface GeminiError {
  error?: { message?: string; status?: string };
}

function mapGeminiFailure(status: number, body: string): string {
  let parsed: GeminiError = {};
  try {
    parsed = JSON.parse(body) as GeminiError;
  } catch {
    parsed = {};
  }
  const message = (parsed.error?.message ?? "").toLowerCase();

  if (status === 400 && message.includes("api key")) return "Gemini key is invalid";
  if (status === 401 || status === 403) return "Gemini key is invalid";
  if (status === 429) {
    if (message.includes("quota") || message.includes("billing")) {
      return "Gemini account has no quota left — check billing at aistudio.google.com";
    }
    return "Rate limited, try again in a moment";
  }
  return "Topic generation failed. Try again in a moment.";
}

export const generateTopics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }): Promise<GenerateResult> => {
    const apiKey = process.env["GEMINI_API_KEY"];
    if (!apiKey) {
      return { ok: false, error: "Gemini key is not configured yet." };
    }

    const { supabase, userId } = context;

    const { data: channel, error: channelError } = await supabase
      .from("channels")
      .select("id, user_id, handle, niche, audience, clip_style")
      .eq("id", data.channelId)
      .maybeSingle();

    if (channelError) return { ok: false, error: "Could not load that channel." };
    if (!channel || channel.user_id !== userId) {
      return { ok: false, error: "You do not have access to that channel." };
    }

    const { data: covered } = await supabase
      .from("topics")
      .select("title")
      .eq("channel_id", channel.id)
      .order("created_at", { ascending: false })
      .limit(25);

    const { data: topClips } = await supabase
      .from("clips")
      .select("title, views")
      .eq("channel_id", channel.id)
      .order("views", { ascending: false })
      .limit(5);

    const coveredList = (covered ?? []).map((t) => `- ${t.title}`).join("\n") || "- (nothing yet)";
    const clipList =
      (topClips ?? []).map((c) => `- ${c.title} — ${Number(c.views).toLocaleString()} views`).join("\n") ||
      "- (no posted clips yet)";

    const userMessage = [
      `Channel: ${channel.handle}`,
      `Niche: ${channel.niche || "not specified"}`,
      `Audience: ${channel.audience || "not specified"}`,
      `Clip style: ${channel.clip_style || "not specified"}`,
      `Extra keywords / angle: ${data.extraKeywords?.trim() || "none given"}`,
      `Tone: ${data.tone?.trim() || "neutral"}`,
      `Today: ${new Date().toISOString().slice(0, 10)}`,
      "",
      `Already covered (avoid all of these):\n${coveredList}`,
      "",
      `Top-performing clips on this channel:\n${clipList}`,
      "",
      `Produce exactly ${data.count} ideas.`,
    ].join("\n");

    const model = data.model ?? DEFAULT_MODEL;

    let response: Response;
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "x-goog-api-key": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ role: "user", parts: [{ text: userMessage }] }],
            generationConfig: {
              temperature: 0.9,
              responseMimeType: "application/json",
              responseSchema: schemaFor(data.count),
            },
          }),
        },
      );
    } catch {
      return { ok: false, error: "Could not reach Gemini. Check the connection and retry." };
    }

    if (!response.ok) {
      const body = await response.text();
      console.error(`Gemini request failed [${response.status}]`);
      return { ok: false, error: mapGeminiFailure(response.status, body) };
    }

    const payload = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const content = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!content.trim()) return { ok: false, error: "Gemini returned an empty response. Retry." };

    let parsed: { topics?: Suggestion[] };
    try {
      parsed = JSON.parse(content) as { topics?: Suggestion[] };
    } catch {
      return { ok: false, error: "Gemini returned an unreadable response. Retry." };
    }

    const topics = (parsed.topics ?? []).map((t) => ({
      title: String(t.title ?? "").slice(0, 200),
      search_term: String(t.search_term ?? ""),
      hook: String(t.hook ?? ""),
      why: String(t.why ?? ""),
      score: Math.max(0, Math.min(100, Math.round(Number(t.score) || 0))),
      suggested_date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.suggested_date))
        ? String(t.suggested_date)
        : new Date().toISOString().slice(0, 10),
    }));

    if (topics.length === 0) return { ok: false, error: "No usable ideas came back. Retry." };
    return { ok: true, topics };
  });
