import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const MAX_CLIP_SECONDS = 180;

export interface ClipMoment {
  start_time: string;
  end_time: string;
  title: string;
  hook: string;
  why: string;
  score: number;
  trimmed: boolean;
  seconds: number;
}

export type FindClipsResult =
  | { ok: true; videoTitle: string; moments: ClipMoment[]; notice?: string }
  | { ok: false; error: string };

const inputSchema = z.object({
  channelId: z.string().uuid(),
  youtubeUrl: z.string().min(8).max(400),
});

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    moments: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          start_time: { type: "STRING" },
          end_time: { type: "STRING" },
          title: { type: "STRING" },
          hook: { type: "STRING" },
          why: { type: "STRING" },
          score: { type: "INTEGER" },
        },
        required: ["start_time", "end_time", "title", "hook", "why", "score"],
        propertyOrdering: ["start_time", "end_time", "title", "hook", "why", "score"],
      },
    },
  },
  required: ["moments"],
} as const;

const SYSTEM_PROMPT = `You are a clip editor who finds the strongest short-form moments inside a long video. You watch the actual footage and only report moments that genuinely exist in it — never invented beats, never filler.

For each moment:
- "start_time" and "end_time" are timestamps in the source video in MM:SS form. Every clip must be shorter than 180 seconds; prefer 20-70 seconds.
- "title" is the short-form video title, under 70 characters, concrete, sentence case, no emoji, no clickbait punctuation.
- "hook" is the exact on-screen text or spoken line for the first three seconds.
- "why" is one sentence on why this moment holds attention.
- "score" is an honest 0-100 strength estimate. Most usable moments land between 55 and 80; do not inflate.

Return the 8 strongest moments, ordered strongest first, spread across the video rather than clustered in one section.`;

interface RawMoment {
  start_time?: string;
  end_time?: string;
  title?: string;
  hook?: string;
  why?: string;
  score?: number;
}

function videoIdFrom(url: string): string | null {
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/(?:shorts|live|embed)\/)([\w-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(trimmed);
    if (match?.[1]) return match[1];
  }
  return /^[\w-]{11}$/.test(trimmed) ? trimmed : null;
}

function toSeconds(value: string): number | null {
  const match = /^(\d{1,3}):([0-5]\d)$/.exec(value.trim());
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  const long = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(value.trim());
  if (long) return Number(long[1]) * 3600 + Number(long[2]) * 60 + Number(long[3]);
  return null;
}

function toStamp(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

interface VideoStatusResponse {
  items?: {
    snippet?: { title?: string };
    status?: { privacyStatus?: string };
  }[];
}

/**
 * Sends a public YouTube URL straight to Gemini as video input and returns the
 * strongest timestamped clip moments in it.
 */
export const findClips = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }): Promise<FindClipsResult> => {
    const { supabase } = context;

    // Row-level security only returns channels in the caller's workspace.
    const { data: channel } = await supabase
      .from("channels")
      .select("id, handle, niche, audience, clip_style")
      .eq("id", data.channelId)
      .maybeSingle();
    if (!channel) {
      return { ok: false, error: "You do not have access to that channel." };
    }

    const videoId = videoIdFrom(data.youtubeUrl);
    if (!videoId) return { ok: false, error: "That does not look like a YouTube video link." };

    // Public videos only — Gemini cannot read private or unlisted footage.
    let videoTitle = "";
    const apiKey = process.env["YOUTUBE_API_KEY"];
    if (apiKey) {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id=${videoId}&key=${encodeURIComponent(apiKey)}`,
      );
      if (res.ok) {
        const payload = (await res.json()) as VideoStatusResponse;
        const item = payload.items?.[0];
        if (!item) {
          return {
            ok: false,
            error: "That video is private, unlisted or unavailable — only public videos can be analysed.",
          };
        }
        if (item.status?.privacyStatus !== "public") {
          return { ok: false, error: "Only public videos can be analysed — this one is not public." };
        }
        videoTitle = item.snippet?.title ?? "";
      }
    }

    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const instruction = [
      `Channel: ${channel.handle}`,
      `Niche: ${channel.niche || "not specified"}`,
      `Audience: ${channel.audience || "not specified"}`,
      `Clip style: ${channel.clip_style || "not specified"}`,
      "",
      "Watch this video and return the 8 strongest clip moments for that channel.",
    ].join("\n");

    const { geminiJson } = await import("@/lib/gemini.server");
    const result = await geminiJson<{ moments?: RawMoment[] }>({
      systemPrompt: SYSTEM_PROMPT,
      parts: [{ file_data: { file_uri: canonicalUrl } }, { text: instruction }],
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.5,
    });

    if (!result.ok) return { ok: false, error: result.error };

    let dropped = 0;
    let trimmedCount = 0;
    const moments: ClipMoment[] = [];

    for (const raw of result.value.moments ?? []) {
      const start = toSeconds(String(raw.start_time ?? ""));
      const rawEnd = toSeconds(String(raw.end_time ?? ""));
      if (start === null || rawEnd === null || rawEnd <= start) {
        dropped += 1;
        continue;
      }
      let end = rawEnd;
      let trimmed = false;
      if (end - start > MAX_CLIP_SECONDS) {
        // A suggestion over the limit is trimmed rather than silently kept.
        end = start + MAX_CLIP_SECONDS;
        trimmed = true;
        trimmedCount += 1;
      }
      moments.push({
        start_time: toStamp(start),
        end_time: toStamp(end),
        seconds: end - start,
        trimmed,
        title: String(raw.title ?? "").slice(0, 200),
        hook: String(raw.hook ?? "").slice(0, 240),
        why: String(raw.why ?? "").slice(0, 240),
        score: Math.max(0, Math.min(100, Math.round(Number(raw.score) || 0))),
      });
      if (moments.length === 8) break;
    }

    if (moments.length === 0) {
      return { ok: false, error: "No usable clip moments came back for that video. Retry." };
    }

    const notes: string[] = [];
    if (trimmedCount > 0) {
      notes.push(`${trimmedCount} suggestion${trimmedCount === 1 ? "" : "s"} trimmed to 3 minutes.`);
    }
    if (dropped > 0) {
      notes.push(`${dropped} suggestion${dropped === 1 ? "" : "s"} dropped for unreadable timestamps.`);
    }

    return notes.length > 0
      ? { ok: true, videoTitle, moments, notice: notes.join(" ") }
      : { ok: true, videoTitle, moments };
  });
