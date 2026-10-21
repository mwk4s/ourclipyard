import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  disconnectYoutube,
  listYoutubeConnections,
  refreshYouTube,
  saveYouTubeLink,
  startYoutubeOAuth,
  syncChannelAnalytics,
  type ConnectionSummary,
} from "@/lib/youtube.functions";

/** The YouTube dashboard's Refresh button (analytics when signed in, else public numbers). */
export function useRefreshYouTube() {
  const refresh = useServerFn(refreshYouTube);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (channelId: string) => refresh({ data: { channelId } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace"] });
      void queryClient.invalidateQueries({ queryKey: ["youtube-connections"] });
    },
  });
}

/** Refreshes several channels in sequence (each: analytics if signed in, else public numbers). */
export function useRefreshAllYouTube() {
  const refresh = useServerFn(refreshYouTube);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (channelIds: string[]): Promise<{ refreshed: number; failed: number }> => {
      let refreshed = 0;
      let failed = 0;
      for (const channelId of channelIds) {
        const result = await refresh({ data: { channelId } });
        if (result.ok) refreshed += 1;
        else failed += 1;
      }
      return { refreshed, failed };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace"] });
      void queryClient.invalidateQueries({ queryKey: ["youtube-connections"] });
    },
  });
}

/** Saves a channel's YouTube link, for channels whose @handle YouTube doesn't know. */
export function useSaveYouTubeLink() {
  const save = useServerFn(saveYouTubeLink);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { channelId: string; url: string }) => save({ data: vars }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["workspace"] }),
  });
}

export const youtubeConnectionsKey = ["youtube-connections"] as const;

export function useYoutubeConnections() {
  const list = useServerFn(listYoutubeConnections);
  return useQuery<ConnectionSummary[]>({
    queryKey: youtubeConnectionsKey,
    queryFn: () => list(),
    staleTime: 30_000,
  });
}

export function useConnectionFor(channelId: string | null | undefined) {
  const { data } = useYoutubeConnections();
  if (!channelId) return undefined;
  return data?.find((row) => row.channelId === channelId);
}

export function useStartYoutubeConnect() {
  const start = useServerFn(startYoutubeOAuth);
  return useMutation({
    mutationFn: (channelId: string) => start({ data: { channelId } }),
  });
}

export function useSyncChannel() {
  const sync = useServerFn(syncChannelAnalytics);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { channelId: string; days?: number }) => sync({ data: vars }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: youtubeConnectionsKey });
      void queryClient.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
}

export function useDisconnectYoutube() {
  const disconnect = useServerFn(disconnectYoutube);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (channelId: string) => disconnect({ data: { channelId } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: youtubeConnectionsKey });
    },
  });
}

/** "synced 4h ago" style label. */
export function relativeTime(iso: string | null): string {
  if (!iso) return "never synced";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "synced just now";
  if (mins < 60) return `synced ${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `synced ${hours}h ago`;
  return `synced ${Math.round(hours / 24)}d ago`;
}

/** Syncs every connected channel in sequence and refreshes the workspace once. */
export function useSyncAllChannels() {
  const sync = useServerFn(syncChannelAnalytics);
  const { data } = useYoutubeConnections();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<{ synced: number; failed: number }> => {
      const connected = (data ?? []).filter((row) => row.isConnected);
      let synced = 0;
      let failed = 0;
      for (const row of connected) {
        const result = await sync({ data: { channelId: row.channelId, days: 30 } });
        if (result.ok) synced += 1;
        else failed += 1;
      }
      return { synced, failed };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: youtubeConnectionsKey });
      void queryClient.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
}
