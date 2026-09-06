import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchTrending, type TrendingResult } from "@/lib/trending.functions";

export const trendingKey = (channelId: string) => ["trending", channelId] as const;

export function useTrending(channelId: string) {
  return useQuery<TrendingResult>({
    queryKey: trendingKey(channelId),
    queryFn: () => fetchTrending({ data: { channelId } }),
    enabled: channelId.length > 0,
    staleTime: 6 * 3600 * 1000,
  });
}

export function useRefreshTrending(channelId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => fetchTrending({ data: { channelId, force: true } }),
    onSuccess: (result) => qc.setQueryData(trendingKey(channelId), result),
  });
}
