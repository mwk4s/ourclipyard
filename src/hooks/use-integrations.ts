import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { integrationStatus, sendTestAlert, type IntegrationStatus } from "@/lib/alerts.functions";
import {
  disconnectTikTok,
  listTikTokConnections,
  startTikTokOAuth,
  syncTikTokNow,
} from "@/lib/tiktok.functions";
import { addCompetitor, syncCompetitorsNow } from "@/lib/competitors.functions";
import { fetchCompetitors, removeCompetitor } from "@/lib/db";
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

// ── Competitors ─────────────────────────────────────────────────────────────

export const competitorsKey = ["competitors"] as const;

export function useCompetitors() {
  return useQuery({ queryKey: competitorsKey, queryFn: fetchCompetitors, staleTime: 60_000 });
}

export function useAddCompetitor() {
  const add = useServerFn(addCompetitor);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { channelId: string; input: string }) => add({ data: vars }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: competitorsKey }),
  });
}

export function useSyncCompetitors() {
  const sync = useServerFn(syncCompetitorsNow);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (channelId: string) => sync({ data: { channelId } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: competitorsKey }),
  });
}

export function useRemoveCompetitor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => removeCompetitor(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: competitorsKey }),
  });
}
