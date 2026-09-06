import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  applySchedule,
  fetchWorkspace,
  insertChannel,
  insertTopics,
  moveTopic,
  type ColumnId,
  type NewChannelInput,
  type NewTopicInput,
  type ScheduleAssignment,
  type Workspace,
} from "@/lib/db";
import { seedDemoData } from "@/lib/demo-data";

const EMPTY: Workspace = { channels: [], topics: [], clips: [], schedule: [] };

export const workspaceKey = ["workspace"] as const;

export function useWorkspace(): { data: Workspace; isLoading: boolean; error: Error | null } {
  const query = useQuery({ queryKey: workspaceKey, queryFn: fetchWorkspace });
  return {
    data: query.data ?? EMPTY,
    isLoading: query.isLoading,
    error: (query.error as Error | null) ?? null,
  };
}

export function useMoveTopic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ColumnId }) => moveTopic(id, status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: workspaceKey }),
  });
}

export function useAddTopics() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (inputs: NewTopicInput[]) => insertTopics(inputs),
    onSuccess: () => void qc.invalidateQueries({ queryKey: workspaceKey }),
  });
}

export function useAddChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewChannelInput) => insertChannel(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: workspaceKey }),
  });
}

export function useSeedDemoData() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => seedDemoData(),
    onSuccess: () => void qc.invalidateQueries({ queryKey: workspaceKey }),
  });
}

/** Writes the dates chosen by "Plan the week". */
export function useApplySchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (assignments: ScheduleAssignment[]) => applySchedule(assignments),
    onSuccess: () => void qc.invalidateQueries({ queryKey: workspaceKey }),
  });
}
