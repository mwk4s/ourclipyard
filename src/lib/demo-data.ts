import { supabase } from "@/integrations/supabase/client";
import { currentUserId, currentWorkspaceId, isoDay, type ColumnId } from "@/lib/db";

interface DemoTopic {
  title: string;
  searchTerm: string;
  hook: string;
  why: string;
  score: number;
  status: ColumnId;
  offset: number;
}

const DEMO_TOPICS: DemoTopic[] = [
  {
    title: "The pause before the punch nobody replayed",
    searchTerm: "full round slow motion archive",
    hook: "Watch his back foot, not his hands.",
    why: "The audience argues about this exchange every week and never sees the setup.",
    score: 82,
    status: "idea",
    offset: 2,
  },
  {
    title: "Three frames that changed how this read looks",
    searchTerm: "post fight breakdown raw footage",
    hook: "Freeze it here. Now count.",
    why: "Frame-level detail is the format this channel already wins with.",
    score: 74,
    status: "idea",
    offset: 3,
  },
  {
    title: "Why the room went quiet for four seconds",
    searchTerm: "crowd reaction uncut audio",
    hook: "Nobody in the building said a word.",
    why: "Atmosphere clips outperform analysis clips on this feed.",
    score: 69,
    status: "idea",
    offset: 5,
  },
  {
    title: "The 40-minute story in 12 seconds",
    searchTerm: "full segment vod replay",
    hook: "You only need the last twelve seconds.",
    why: "Short recaps convert new viewers into subscribers fastest here.",
    score: 77,
    status: "sourcing",
    offset: 4,
  },
  {
    title: "He did the same thing twice and nobody noticed",
    searchTerm: "repeat pattern compilation",
    hook: "Second time, same tell.",
    why: "Pattern-spotting is the channel's signature and drives comment threads.",
    score: 85,
    status: "sourcing",
    offset: 6,
  },
  {
    title: "The setup was two clips earlier",
    searchTerm: "earlier round footage",
    hook: "This started long before the finish.",
    why: "It rewards regular viewers who watched the earlier upload.",
    score: 71,
    status: "edited",
    offset: 1,
  },
  {
    title: "Everyone got this timeline backwards",
    searchTerm: "timeline explained original clip",
    hook: "The order everyone repeats is wrong.",
    why: "Correction clips pull in the people arguing in other comment sections.",
    score: 79,
    status: "edited",
    offset: 2,
  },
  {
    title: "One line buried on page four",
    searchTerm: "official statement read aloud",
    hook: "Page four, paragraph two.",
    why: "Document details give the channel authority no reaction clip can match.",
    score: 66,
    status: "posted",
    offset: -3,
  },
  {
    title: "The cut that made it go wide",
    searchTerm: "viral clip original upload",
    hook: "This is the version that travelled.",
    why: "Meta clips about the channel's own reach perform well as filler days.",
    score: 61,
    status: "posted",
    offset: -6,
  },
];

const DEMO_CLIPS: { title: string; offset: number; views: number }[] = [
  { title: "One line buried on page four", offset: -3, views: 41200 },
  { title: "The cut that made it go wide", offset: -6, views: 128400 },
  { title: "He never stopped moving forward", offset: -9, views: 76800 },
  { title: "The quiet answer to the loud take", offset: -12, views: 34900 },
  { title: "Two seconds that ended the debate", offset: -17, views: 96300 },
  { title: "Nobody clipped this part", offset: -23, views: 52100 },
];

/** Seeds a believable starter workspace for the signed-in user. */
export async function seedDemoData(): Promise<void> {
  const userId = await currentUserId();

  const { data: existing, error: existingError } = await supabase
    .from("channels")
    .select("id, handle")
    .eq("handle", "@cleanbear08")
    .limit(1);
  if (existingError) throw new Error(existingError.message);

  let channelId = existing?.[0]?.id;

  if (!channelId) {
    const workspaceId = await currentWorkspaceId();
    const { data, error } = await supabase
      .from("channels")
      .insert({
        user_id: userId,
        workspace_id: workspaceId,
        handle: "@cleanbear08",
        channel_url: "youtube.com/@cleanbear08",
        niche: "Fight breakdowns and highlight clips",
        audience: "Fans who watch every card and argue about the details afterwards",
        clip_style: "Tight 30-60s cuts, on-screen text, slow-motion replays, no face cam",
        weekly_target: 8,
        accent_color: "#5B8DEF",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    channelId = data.id;
  }

  const stats = Array.from({ length: 30 }, (_, i) => {
    const wave = Math.sin(i / 3.2) * 0.22 + Math.sin(i / 1.4) * 0.08;
    return {
      user_id: userId,
      channel_id: channelId,
      date: isoDay(i - 29),
      subscribers: 18400 + i * 96 + Math.round(wave * 140),
      views: Math.round(21000 + i * 380 + wave * 12000),
      video_count: 148 + Math.floor(i / 2),
    };
  });
  const { error: statsError } = await supabase
    .from("channel_stats")
    .upsert(stats, { onConflict: "channel_id,date" });
  if (statsError) throw new Error(statsError.message);

  const { error: topicsError } = await supabase.from("topics").insert(
    DEMO_TOPICS.map((t, i) => ({
      user_id: userId,
      channel_id: channelId,
      title: t.title,
      search_term: t.searchTerm,
      hook: t.hook,
      why: t.why,
      score: t.score,
      status: t.status,
      target_date: isoDay(t.offset),
      position: i,
      source: "manual" as const,
    })),
  );
  if (topicsError) throw new Error(topicsError.message);

  const { error: clipsError } = await supabase.from("clips").insert(
    DEMO_CLIPS.map((c) => ({
      user_id: userId,
      channel_id: channelId,
      title: c.title,
      posted_at: isoDay(c.offset),
      views: c.views,
    })),
  );
  if (clipsError) throw new Error(clipsError.message);
}
