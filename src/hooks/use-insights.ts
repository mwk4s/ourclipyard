import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchInsights, type Insight } from "@/lib/db";
import { analyzePerformance, type AnalyzeResult } from "@/lib/insights.functions";

export const insightsKey = ["insights"] as const;

export function useInsights(): { data: Insight[]; isLoading: boolean } {
  const query = useQuery({
    queryKey: insightsKey,
    queryFn: fetchInsights,
    staleTime: 5 * 60_000,
  });
  return { data: query.data ?? [], isLoading: query.isLoading };
}

/** Runs the weekly analysis for one channel on demand. */
export function useAnalyzePerformance() {
  const run = useServerFn(analyzePerformance);
  const queryClient = useQueryClient();
  return useMutation<AnalyzeResult, Error, { channelId: string; force?: boolean }>({
    mutationFn: (vars) => run({ data: vars }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: insightsKey });
      void queryClient.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
}
