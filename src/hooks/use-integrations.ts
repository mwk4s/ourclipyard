import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { integrationStatus, sendTestAlert, type IntegrationStatus } from "@/lib/alerts.functions";
import {
  disconnectTikTok,
  listTikTokConnections,
  startTikTokOAuth,
  syncTikTokNow,
} from "@/lib/tiktok.functions";
import { refreshYouTube } from "@/lib/youtube.functions";
import { workspaceKey } from "@/hooks/use-workspace";

export function useIntegrationStatus() {
  const status = useServerFn(integrationStatus);
  return useQuery<IntegrationStatus>({
    queryKey: ["integration-status"],
    queryFn: () => status(),
    staleTime: 5 * 60_000,
  });
}

export function useSendTestAlert() {
  const send = useServerFn(sendTestAlert);
  return useMutation({ mutationFn: () => send() });
}

// ── TikTok API connection ───────────────────────────────────────────────────

export const tiktokConnectionsKey = ["tiktok-connections"] as const;

export function useTikTokConnections() {
  const list = useServerFn(listTikTokConnections);
  return useQuery<string[]>({ queryKey: tiktokConnectionsKey, queryFn: () => list(), staleTime: 30_000 });
}

export function useStartTikTokConnect() {
  const start = useServerFn(startTikTokOAuth);
  return useMutation({ mutationFn: (channelId: string) => start({ data: { channelId } }) });
}

export function useSyncTikTok() {
  const sync = useServerFn(syncTikTokNow);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (channelId: string) => sync({ data: { channelId } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: workspaceKey }),
  });
}

/**
 * "Refresh stats" on the Channels page: every YouTube channel, then every TikTok
 * account that is connected (TikTok accounts tracked by hand have nothing to read).
 */
export function useRefreshAllChannels() {
  const refreshYouTubeChannel = useServerFn(refreshYouTube);
  const syncTikTokAccount = useServerFn(syncTikTokNow);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: { youtube: string[]; tiktok: string[] }) => {
      let refreshed = 0;
      let failed = 0;
      for (const channelId of ids.youtube) {
        const result = await refreshYouTubeChannel({ data: { channelId } });
        if (result.ok) refreshed += 1;
        else failed += 1;
      }
      for (const channelId of ids.tiktok) {
        const result = await syncTikTokAccount({ data: { channelId } });
        if (result.ok) refreshed += 1;
        else failed += 1;
      }
      return { refreshed, failed };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKey });
      void qc.invalidateQueries({ queryKey: ["youtube-connections"] });
    },
  });
}

export function useDisconnectTikTok() {
  const disconnect = useServerFn(disconnectTikTok);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (channelId: string) => disconnect({ data: { channelId } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: tiktokConnectionsKey });
      void qc.invalidateQueries({ queryKey: workspaceKey });
    },
  });
}
