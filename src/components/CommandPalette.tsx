import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { ChannelDot } from "@/components/ui-kit";
import { useWorkspace } from "@/hooks/use-workspace";
import { useSyncAllChannels } from "@/hooks/use-youtube";

const PaletteContext = createContext<() => void>(() => {});

/** Opens the quick search from anywhere (sidebar button, mobile bar). */
export function useOpenPalette(): () => void {
  return useContext(PaletteContext);
}

const PAGES = [
  { label: "Overview", to: "/dashboard" },
  { label: "YouTube dashboard", to: "/youtube" },
  { label: "TikTok dashboard", to: "/tiktok" },
  { label: "Topics", to: "/topics" },
  { label: "Channels", to: "/channels" },
  { label: "Calendar", to: "/calendar" },
  { label: "Insights", to: "/insights" },
  { label: "Settings", to: "/settings" },
] as const;

/** Ctrl/⌘ + K: jump to any page, topic or channel, or run a common action. */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { data } = useWorkspace();
  const syncAll = useSyncAllChannels();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const channelColor = useMemo(() => new Map(data.channels.map((c) => [c.id, c.color])), [data.channels]);
  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <PaletteContext.Provider value={() => setOpen(true)}>
      {children}
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search topics, channels, pages…" />
        <CommandList>
          <CommandEmpty>Nothing matches.</CommandEmpty>
          <CommandGroup heading="Actions">
            <CommandItem onSelect={() => run(() => void navigate({ to: "/idea" }))}>
              New idea
            </CommandItem>
            <CommandItem onSelect={() => run(() => void navigate({ to: "/topics", search: { generate: "1" } }))}>
              Generate topics
            </CommandItem>
            <CommandItem onSelect={() => run(() => void navigate({ to: "/calendar", search: { plan: "1" } }))}>
              Plan the week
            </CommandItem>
            <CommandItem onSelect={() => run(() => syncAll.mutate())}>Refresh YouTube stats</CommandItem>
            <CommandItem onSelect={() => run(() => void navigate({ to: "/channels", search: { add: "1" } }))}>
              Add channel
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Pages">
            {PAGES.map((page) => (
              <CommandItem key={page.to} onSelect={() => run(() => void navigate({ to: page.to }))}>
                {page.label}
              </CommandItem>
            ))}
          </CommandGroup>
          {data.channels.length > 0 ? (
            <CommandGroup heading="Channels">
              {data.channels.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`channel ${c.handle} ${c.niche}`}
                  onSelect={() => run(() => void navigate({ to: "/channels", search: { open: c.id } }))}
                >
                  <ChannelDot color={c.color} size={6} />
                  <span className="ml-2">{c.handle}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {data.topics.length > 0 ? (
            <CommandGroup heading="Topics">
              {data.topics.map((t) => (
                <CommandItem
                  key={t.id}
                  value={`topic ${t.title} ${t.searchTerm}`}
                  onSelect={() => run(() => void navigate({ to: "/topics", search: { topic: t.id } }))}
                >
                  <ChannelDot color={channelColor.get(t.channelId) ?? "#8B93A5"} size={6} />
                  <span className="ml-2 truncate">{t.title}</span>
                  <CommandShortcut>{t.column}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
      </CommandDialog>
    </PaletteContext.Provider>
  );
}
