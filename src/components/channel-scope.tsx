import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { channels, type Channel } from "@/data/mock";

export type Scope = "all" | string;

interface ScopeValue {
  scope: Scope;
  setScope: (s: Scope) => void;
  activeChannels: Channel[];
  channelById: (id: string) => Channel;
  inScope: (channelId: string) => boolean;
}

const ScopeContext = createContext<ScopeValue | null>(null);

export function ChannelScopeProvider({ children }: { children: ReactNode }) {
  const [scope, setScope] = useState<Scope>("all");

  const value = useMemo<ScopeValue>(() => {
    const activeChannels = scope === "all" ? channels : channels.filter((c) => c.id === scope);
    return {
      scope,
      setScope,
      activeChannels,
      channelById: (id) => channels.find((c) => c.id === id) ?? channels[0]!,
      inScope: (channelId) => scope === "all" || channelId === scope,
    };
  }, [scope]);

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

const fallbackScope: ScopeValue = {
  scope: "all",
  setScope: () => {},
  activeChannels: channels,
  channelById: (id) => channels.find((c) => c.id === id) ?? channels[0]!,
  inScope: () => true,
};

export function useScope(): ScopeValue {
  return useContext(ScopeContext) ?? fallbackScope;
}
