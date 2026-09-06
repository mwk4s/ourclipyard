import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import type { Channel } from "@/lib/db";

export type Scope = "all" | string;

interface ScopeValue {
  scope: Scope;
  setScope: (s: Scope) => void;
  channels: Channel[];
  activeChannels: Channel[];
  channelById: (id: string) => Channel | undefined;
  inScope: (channelId: string) => boolean;
  loading: boolean;
}

const ScopeContext = createContext<ScopeValue | null>(null);

export function ChannelScopeProvider({ children }: { children: ReactNode }) {
  const [scope, setScope] = useState<Scope>("all");
  const { data, isLoading } = useWorkspace();
  const channels = data.channels;

  const value = useMemo<ScopeValue>(() => {
    const activeChannels = scope === "all" ? channels : channels.filter((c) => c.id === scope);
    return {
      scope,
      setScope,
      channels,
      activeChannels: activeChannels.length > 0 ? activeChannels : channels,
      channelById: (id) => channels.find((c) => c.id === id),
      inScope: (channelId) => scope === "all" || channelId === scope,
      loading: isLoading,
    };
  }, [scope, channels, isLoading]);

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

const fallbackScope: ScopeValue = {
  scope: "all",
  setScope: () => {},
  channels: [],
  activeChannels: [],
  channelById: () => undefined,
  inScope: () => true,
  loading: false,
};

export function useScope(): ScopeValue {
  return useContext(ScopeContext) ?? fallbackScope;
}
