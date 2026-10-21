import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  addComment,
  applySchedule,
  deleteTikTokPost,
  deleteTopic,
  fetchComments,
  deleteChannel,
  fetchWorkspace,
  insertChannel,
  insertTikTokPost,
  insertTopics,
  linkClipToTopic,
  linkTikTokPostToClip,
  moveTopic,
  removeTikTokAccount,
  updateTikTokPostNumbers,
  updateTopic,
  upsertTikTokAccount,
  type ColumnId,
  type NewChannelInput,
  type NewTikTokPost,
  type NewTopicInput,
  type ScheduleAssignment,
  type TikTokNumbers,
  type TikTokPost,
  type Topic,
  type TopicComment,
  type TopicPatch,
  type Workspace,
} from "@/lib/db";
import { seedDemoData } from "@/lib/demo-data";
import { isTikTokUrl, youtubeVideoId } from "@/lib/links";
import { lookupTikTokPost } from "@/lib/tiktok.functions";

const EMPTY: Workspace = {
  workspaceId: null,
  members: [],
  channels: [],
  topics: [],
  clips: [],
  tiktokPosts: [],
  schedule: [],
};

export const workspaceKey = ["workspace"] as const;

export function useWorkspace(): { data: Workspace; isLoading: boolean; error: Error | null } {
  const query = useQuery({ queryKey: workspaceKey, queryFn: fetchWorkspace });
  return {
    data: query.data ?? EMPTY,
    isLoading: query.isLoading,
    error: (query.error as Error | null) ?? null,
  };
}

/** A mutation that refreshes the workspace when it succeeds. */
function useWorkspaceMutation<T>(fn: (input: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => void qc.invalidateQueries({ queryKey: workspaceKey }),
  });
}

export function useMoveTopic() {
  return useWorkspaceMutation(({ id, status }: { id: string; status: ColumnId }) =>
    moveTopic(id, status),
  );
}

export function useUpdateTopic() {
  return useWorkspaceMutation(({ id, patch }: { id: string; patch: TopicPatch }) =>
    updateTopic(id, patch),
  );
}

export function useDeleteTopic() {
  return useWorkspaceMutation((id: string) => deleteTopic(id));
}

export function useAddTopics() {
  return useWorkspaceMutation((inputs: NewTopicInput[]) => insertTopics(inputs));
}

export function useAddChannel() {
  return useWorkspaceMutation((input: NewChannelInput) => insertChannel(input));
}

export function useDeleteChannel() {
  return useWorkspaceMutation((channelId: string) => deleteChannel(channelId));
}

export function useSeedDemoData() {
  return useWorkspaceMutation((_: void) => seedDemoData());
}

/** Writes the dates chosen by "Plan the week". */
export function useApplySchedule() {
  return useWorkspaceMutation((assignments: ScheduleAssignment[]) => applySchedule(assignments));
}

// ── Comments ────────────────────────────────────────────────────────────────

export function useComments(topicId: string | null) {
  return useQuery<TopicComment[]>({
    queryKey: ["topic-comments", topicId],
    queryFn: () => fetchComments(topicId ?? ""),
    enabled: Boolean(topicId),
  });
}

export function useAddComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ topic, body }: { topic: Topic; body: string }) => addComment(topic, body),
    onSuccess: (_, vars) =>
      void qc.invalidateQueries({ queryKey: ["topic-comments", vars.topic.id] }),
  });
}

// ── Posting ─────────────────────────────────────────────────────────────────

/**
 * Moves a topic to Posted and keeps the link. A TikTok link is tracked as a
 * TikTok post right away; a YouTube link is matched to the clip once synced.
 */
export function useMarkPosted() {
  const lookup = useServerFn(lookupTikTokPost);
  return useWorkspaceMutation(async ({ topic, url }: { topic: Topic; url: string }) => {
    const link = url.trim();
    await updateTopic(topic.id, {
      status: "posted",
      postedUrl: link || null,
      postedAt: new Date().toISOString(),
    });
    if (!link) return;
    if (isTikTokUrl(link)) {
      const result = await lookup({ data: { url: link } });
      if (!result.ok) throw new Error(result.error);
      await insertTikTokPost({ ...result.info, channelId: topic.channelId, topicId: topic.id });
      return;
    }
    const videoId = youtubeVideoId(link);
    if (videoId) await linkClipToTopic(videoId, topic.id);
  });
}

// ── TikTok (manual tracking) ────────────────────────────────────────────────

export function useSaveTikTokAccount() {
  return useWorkspaceMutation(
    ({ channelId, handle, followers }: { channelId: string; handle: string; followers: number }) =>
      upsertTikTokAccount(channelId, handle, followers),
  );
}

export function useRemoveTikTokAccount() {
  return useWorkspaceMutation((accountId: string) => removeTikTokAccount(accountId));
}

export function useAddTikTokPost() {
  const lookup = useServerFn(lookupTikTokPost);
  return useWorkspaceMutation(
    async ({ channelId, url, clipId }: { channelId: string; url: string; clipId?: string | null }) => {
      const result = await lookup({ data: { url } });
      if (!result.ok) throw new Error(result.error);
      const post: NewTikTokPost = { ...result.info, channelId, clipId: clipId ?? null };
      await insertTikTokPost(post);
    },
  );
}

export function useUpdateTikTokNumbers() {
  return useWorkspaceMutation(({ post, numbers }: { post: TikTokPost; numbers: TikTokNumbers }) =>
    updateTikTokPostNumbers(post, numbers),
  );
}

export function useLinkTikTokToClip() {
  return useWorkspaceMutation(({ postId, clipId }: { postId: string; clipId: string | null }) =>
    linkTikTokPostToClip(postId, clipId),
  );
}

export function useDeleteTikTokPost() {
  return useWorkspaceMutation((postId: string) => deleteTikTokPost(postId));
}
