import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Swap this to change the model used for topic generation. */
const DEFAULT_MODEL = "gemini-3.6-flash";
const ALLOWED_MODELS = ["gemini-3.6-flash", "gemini-3.1-pro-preview"] as const;

export interface Suggestion {
  title: string;
  search_term: string;
  hook: string;
  why: string;
  score: number;
  suggested_date: string;
  source_url: string;
  evidence: string;
}

export type GenerateResult =
  | { ok: true; topics: Suggestion[]; notice?: string }
  | { ok: false; error: string };

const inputSchema = z.object({
  channelId: z.string().uuid(),
  extraKeywords: z.string().max(400).optional(),
  tone: z.string().max(80).optional(),
  count: z.number().int().min(1).max(12),
  model: z.enum(ALLOWED_MODELS).optional(),
  ground: z.boolean().optional(),
});

const SYSTEM_PROMPT = `You are a YouTube clip strategist working with a channel that repackages existing footage into short, high-retention clips. You propose concrete, sourceable clip ideas — never generic listicles, never "top 10" filler.

For every idea:
- "title" is the actual video title. Under 70 characters, concrete and specific, sentence case, no ALL-CAPS clickbait, no emoji, no clickbait punctuation stacking.
- "search_term" is the literal phrase the editor types into YouTube or a VOD archive to find the source footage. It must be a search query, not a description.
- "hook" is the first three seconds: the exact narration line or text-on-screen. Short, spoken-sounding, no preamble.
- "why" is one sentence on why THIS specific audience clicks it.
- "score" is an honest 0-100 estimate of hook strength. Most solid ideas land between 55 and 80; 90+ is rare and reserved for ideas you would bet the week on. Do not inflate.
- "source_url" is the URL of the source that backs the idea, taken from the research findings when one exists. Leave it as an empty string when nothing backs it.
- "evidence" is the single real data point that justifies the idea, e.g. "similar clip hit 2.1M views 3 days ago". Leave it empty when the research findings contain nothing relevant.
- "suggested_date" is an ISO date (YYYY-MM-DD) spread across the next 14 days from today, roughly evenly, no two ideas bunched on one day unless necessary.

Hard rules: never repeat, rephrase, or slightly re-angle anything on the "already covered" list. When top-performing clips are provided, lean into the patterns that made them work (format, framing, subject type, title shape) instead of inventing an unrelated direction.`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    topics: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          search_term: { type: "STRING" },
          hook: { type: "STRING" },
          why: { type: "STRING" },
          score: { type: "INTEGER" },
          suggested_date: { type: "STRING" },
          source_url: { type: "STRING" },
          evidence: { type: "STRING" },
        },
        required: [
          "title",
          "search_term",
          "hook",
          "why",
          "score",
          "suggested_date",
          "source_url",
          "evidence",
        ],
        propertyOrdering: [
          "title",
          "search_term",
          "hook",
          "why",
          "score",
          "suggested_date",
          "source_url",
          "evidence",
        ],
      },
    },
  },
  required: ["topics"],
} as const;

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
  const detail = `${parsed.error?.status ?? ""} ${parsed.error?.message ?? ""}`.toUpperCase();

  if (status === 400 && detail.includes("API_KEY_INVALID")) {
    return "Gemini API key is invalid — check the GEMINI_API_KEY secret";
  }
  if (status === 403) return "Gemini API is not enabled for this key's project";
  if (status === 429) return "Gemini free-tier rate limit hit — wait a minute and try again";
  if (status === 503) return "Gemini is overloaded, retry shortly";
  return "Topic generation failed. Try again in a moment.";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface GeminiPayload {
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string }[] };
    groundingMetadata?: {
      groundingChunks?: { web?: { uri?: string; title?: string } }[];
    };
  }[];
  promptFeedback?: { blockReason?: string };
}

/** One POST to Gemini, retried once after 2s on 429/503. */
async function geminiFetch(model: string, apiKey: string, body: string): Promise<Response> {
  const call = (): Promise<Response> =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body,
    });
  let response = await call();
  if (response.status === 429 || response.status === 503) {
    await sleep(2000);
    response = await call();
  }
  return response;
}

function payloadText(payload: GeminiPayload): string {
  return payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
}

const RESEARCH_PROMPT = `You are a research assistant for a YouTube clip channel. Use Google Search to find what is actually happening in this channel's niche THIS WEEK: releases, results, drama, launches, announcements, viral moments. Report only things you can verify with a source, each as a short bullet with the concrete detail (date, number, name) and the source URL. No speculation, no evergreen background, no ideas or titles — findings only.`;

export const generateTopics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }): Promise<GenerateResult> => {
    const apiKey = process.env["GEMINI_API_KEY"];
    if (!apiKey) {
      return { ok: false, error: "Gemini key is not configured yet." };
    }

    const { supabase } = context;

    // Row-level security only returns channels in the caller's workspace.
    const { data: channel, error: channelError } = await supabase
      .from("channels")
      .select("id, handle, niche, audience, clip_style")
      .eq("id", data.channelId)
      .maybeSingle();

    if (channelError) return { ok: false, error: "Could not load that channel." };
    if (!channel) {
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

    // Patterns learned from this channel's real results, plus how far past
    // predictions were off, so the model can recalibrate its own scores.
    const { data: insightRows } = await supabase
      .from("insights")
      .select("finding, confidence, sample_size")
      .eq("channel_id", channel.id)
      .order("created_at", { ascending: false })
      .limit(5);

    const insightList =
      (insightRows ?? [])
        .map((row) => `- ${row.finding} (confidence ${row.confidence}, based on ${row.sample_size} clips)`)
        .join("\n") || "- (no measured patterns yet)";

    // Hooks of posted topics, best-performing first, so new ideas sound like
    // what has actually worked here (YouTube and TikTok reach combined).
    const { data: postedRows } = await supabase
      .from("topics")
      .select("id, hook")
      .eq("channel_id", channel.id)
      .eq("status", "posted")
      .neq("hook", "");
    let hookList = "- (no posted hooks with results yet)";
    const postedIds = (postedRows ?? []).map((row) => row.id);
    if (postedIds.length > 0) {
      const [{ data: hookClips }, { data: hookPosts }] = await Promise.all([
        supabase.from("clips").select("topic_id, lifetime_views, views").in("topic_id", postedIds),
        supabase.from("tiktok_posts").select("topic_id, views").in("topic_id", postedIds),
      ]);
      const reach = new Map<string, number>();
      for (const clip of hookClips ?? []) {
        if (!clip.topic_id) continue;
        const views = Number(clip.lifetime_views) || Number(clip.views);
        reach.set(clip.topic_id, (reach.get(clip.topic_id) ?? 0) + views);
      }
      for (const post of hookPosts ?? []) {
        if (!post.topic_id) continue;
        reach.set(post.topic_id, (reach.get(post.topic_id) ?? 0) + Number(post.views));
      }
      const ranked = (postedRows ?? [])
        .filter((row) => reach.has(row.id))
        .sort((a, b) => (reach.get(b.id) ?? 0) - (reach.get(a.id) ?? 0))
        .slice(0, 5);
      if (ranked.length > 0) {
        hookList = ranked
          .map((row) => `- "${row.hook}" — ${(reach.get(row.id) ?? 0).toLocaleString()} views`)
          .join("\n");
      }
    }

    const { data: scoredRows } = await supabase
      .from("topics")
      .select("title, score, score_error")
      .eq("channel_id", channel.id)
      .not("score_error", "is", null)
      .order("created_at", { ascending: false })
      .limit(15);

    const errors = (scoredRows ?? []).map((row) => Number(row.score_error));
    const calibrationNote =
      errors.length === 0
        ? "- (no scored predictions yet)"
        : (() => {
            const mean = errors.reduce((sum, value) => sum + value, 0) / errors.length;
            const absMean =
              errors.reduce((sum, value) => sum + Math.abs(value), 0) / errors.length;
            const direction = mean > 3 ? "too high" : mean < -3 ? "too low" : "roughly calibrated";
            return [
              `- Past predictions on this channel were ${direction}, off by ${Math.round(absMean)} points on average across ${errors.length} scored ideas.`,
              ...(scoredRows ?? [])
                .slice(0, 6)
                .map(
                  (row) =>
                    `- "${row.title}" predicted ${row.score}, actual percentile ${row.score - Number(row.score_error)}`,
                ),
            ].join("\n");
          })();

    const { data: trendingRows } = await supabase
      .from("trending_videos")
      .select("title, channel_title, views, published_at")
      .eq("channel_id", channel.id)
      .order("views", { ascending: false })
      .limit(15);

    const trendingList = (trendingRows ?? [])
      .map(
        (v) =>
          `- ${v.title} (${v.channel_title}) — ${Number(v.views).toLocaleString()} views, published ${String(v.published_at).slice(0, 10)}`,
      )
      .join("\n");

    let trendingNote: string | undefined =
      trendingList.length === 0 ? "Trending data unavailable — ideas are not grounded in YouTube numbers." : undefined;

    const model = data.model ?? DEFAULT_MODEL;
    const contextBlock = [
      `Channel: ${channel.handle}`,
      `Niche: ${channel.niche || "not specified"}`,
      `Audience: ${channel.audience || "not specified"}`,
      `Clip style: ${channel.clip_style || "not specified"}`,
      `Extra keywords / angle: ${data.extraKeywords?.trim() || "none given"}`,
      `Today: ${new Date().toISOString().slice(0, 10)}`,
      "",
      `Currently trending videos in this niche (real view counts):\n${trendingList || "- (none cached)"}`,
    ].join("\n");

    // Call A — grounded research. Billed per search query, so at most once per action.
    let findings = "";
    if (data.ground !== false) {
      try {
        const researchRes = await geminiFetch(
          model,
          apiKey,
          JSON.stringify({
            system_instruction: { parts: [{ text: RESEARCH_PROMPT }] },
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `${contextBlock}\n\nWhat is happening in this niche this week? Cite sources.`,
                  },
                ],
              },
            ],
            tools: [{ google_search: {} }],
            generationConfig: { temperature: 0.4 },
          }),
        );
        if (researchRes.ok) {
          const researchPayload = (await researchRes.json()) as GeminiPayload;
          findings = payloadText(researchPayload).trim();
          const citations = (researchPayload.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [])
            .map((chunk) => chunk.web?.uri ?? "")
            .filter((uri) => uri.length > 0);
          if (citations.length > 0) {
            findings += `\n\nSource URLs:\n${citations.map((u) => `- ${u}`).join("\n")}`;
          }
        } else {
          console.error(`Gemini research call failed [${researchRes.status}]`);
        }
      } catch {
        findings = "";
      }
      if (!findings) {
        trendingNote = "Live research was unavailable — ideas fall back to channel context only.";
      }
    }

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
      `Patterns that have worked on this channel (measured from real analytics):\n${insightList}`,
      "",
      `Hooks that performed best on this channel (match their style and rhythm, never copy them):\n${hookList}`,
      "",
      `Score calibration — adjust your own scoring accordingly:\n${calibrationNote}`,
      "",
      `Currently trending videos in this niche (real view counts):\n${trendingList || "- (none cached)"}`,
      "",
      `Research findings from live search:\n${findings || "- (no live research available)"}`,
      "",
      `Produce exactly ${data.count} ideas.`,
    ].join("\n");

    const requestBody = JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userMessage }] }],
      generationConfig: {
        temperature: 0.9,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
      },
    });

    let response: Response;
    try {
      response = await geminiFetch(model, apiKey, requestBody);
    } catch {
      return { ok: false, error: "Could not reach Gemini. Check the connection and retry." };
    }

    if (!response.ok) {
      const body = await response.text();
      console.error(`Gemini request failed [${response.status}]`);
      return { ok: false, error: mapGeminiFailure(response.status, body) };
    }

    const payload = (await response.json()) as GeminiPayload;

    const candidate = payload.candidates?.[0];
    if (!candidate) {
      const blocked = payload.promptFeedback?.blockReason;
      return {
        ok: false,
        error: blocked
          ? "Gemini blocked this request for safety. Adjust the keywords and retry."
          : "Gemini returned no suggestions. Retry.",
      };
    }
    if (candidate.finishReason === "SAFETY" || candidate.finishReason === "PROHIBITED_CONTENT") {
      return { ok: false, error: "Gemini blocked this request for safety. Adjust the keywords and retry." };
    }
    if (candidate.finishReason === "MAX_TOKENS") {
      return { ok: false, error: "The response was cut short. Ask for fewer topics and retry." };
    }

    const content = payloadText(payload);
    if (!content.trim()) return { ok: false, error: "Gemini returned an empty response. Retry." };

    let parsed: { topics?: Suggestion[] };
    try {
      parsed = JSON.parse(content) as { topics?: Suggestion[] };
    } catch {
      return { ok: false, error: "Gemini returned an unreadable response. Retry." };
    }

    const topics = (parsed.topics ?? []).slice(0, data.count).map((t) => ({
      source_url: /^https?:\/\//.test(String(t.source_url ?? "")) ? String(t.source_url) : "",
      evidence: String(t.evidence ?? "").slice(0, 240),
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
    return trendingNote ? { ok: true, topics, notice: trendingNote } : { ok: true, topics };
  });
