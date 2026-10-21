import { Link, useRouterState } from "@tanstack/react-router";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChartColumn,
  LayoutDashboard,
  Lightbulb,
  Music2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Users,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useScope } from "@/components/channel-scope";
import { ChannelDot, Label, Logo } from "@/components/ui-kit";
import { compact } from "@/lib/format";
import type { Channel } from "@/lib/db";
import { UserMenu } from "@/components/UserMenu";
import { useOpenPalette } from "@/components/CommandPalette";

const NAV = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/youtube", label: "YouTube", icon: Youtube },
  { to: "/tiktok", label: "TikTok", icon: Music2 },
  { to: "/topics", label: "Topics", icon: Lightbulb },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/insights", label: "Insights", icon: ChartColumn },
  { to: "/channels", label: "Channels", icon: Users },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

/** The five pages that fit the phone's bottom bar; the rest live in the account menu. */
const MOBILE_NAV = NAV.slice(0, 5);
const MOBILE_MORE = NAV.slice(5);

// ── Folding ─────────────────────────────────────────────────────────────────

const COLLAPSE_KEY = "clipyard.sidebar.collapsed";

const SidebarContext = createContext<{ collapsed: boolean; toggle: () => void }>({
  collapsed: false,
  toggle: () => {},
});

/** Whether the desktop sidebar is folded to icons, remembered in this browser. */
export function SidebarProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      // No storage: the sidebar starts open.
    }
  }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
    } catch {
      // Not remembered; it still folds for this visit.
    }
  };
  return <SidebarContext.Provider value={{ collapsed, toggle }}>{children}</SidebarContext.Provider>;
}

export function useSidebar() {
  return useContext(SidebarContext);
}

// ── Desktop sidebar ─────────────────────────────────────────────────────────

function navItemClass(active: boolean): string {
  return cn(
    "transition-editorial flex items-center gap-3 rounded-lg px-3 py-2 text-[14px]",
    active
      ? "bg-[var(--accent-soft)] text-lime font-medium"
      : "text-muted-foreground hover:text-foreground hover:bg-white/[0.04]",
  );
}

const folded = "mx-auto h-10 w-10 justify-center gap-0 px-0";

function ChannelGroup({
  title,
  icon: Icon,
  channels,
  unit,
  addLabel,
  platform,
}: {
  title: string;
  icon: LucideIcon;
  channels: Channel[];
  unit: string;
  addLabel: string;
  platform: Channel["platform"];
}) {
  const { scope, setScope } = useScope();
  const { collapsed } = useSidebar();

  return (
    <div className="mt-3">
      {collapsed ? (
        <div className="text-muted-foreground mx-auto mb-1 grid h-6 w-10 place-items-center" title={title}>
          <Icon size={13} />
        </div>
      ) : (
        <div className="text-muted-foreground flex items-center gap-1.5 px-3 pb-1 text-[11.5px]">
          <Icon size={12} />
          {title}
        </div>
      )}
      {channels.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => setScope(c.id)}
          title={`${c.handle} · ${compact(c.audienceCount)} ${unit}`}
          className={cn(
            navItemClass(scope === c.id),
            collapsed ? cn(folded, "h-9 w-9") : "w-full justify-between gap-2 text-left text-[13px]",
          )}
        >
          {collapsed ? (
            <ChannelDot color={c.color} size={9} />
          ) : (
            <>
              <span className="flex min-w-0 items-center gap-2">
                <ChannelDot color={c.color} />
                <span className="truncate">{c.handle}</span>
              </span>
              <span className="text-[12px] tabular-nums opacity-70">{compact(c.audienceCount)}</span>
            </>
          )}
        </button>
      ))}
      {channels.length === 0 && !collapsed ? (
        <Link
          to="/channels"
          search={{ add: platform }}
          className="text-muted-foreground hover:text-foreground transition-editorial flex items-center gap-2 px-3 py-1.5 text-[12.5px]"
        >
          <Plus size={13} />
          {addLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { scope, setScope, channels } = useScope();
  const { collapsed, toggle } = useSidebar();
  const openPalette = useOpenPalette();
  const youtube = channels.filter((c) => c.platform === "youtube");
  const tiktok = channels.filter((c) => c.platform === "tiktok");

  return (
    <aside
      className={cn(
        "fixed top-0 bottom-0 left-0 z-20 hidden flex-col transition-[width] duration-200 lg:flex",
        collapsed ? "w-[76px]" : "w-[240px]",
      )}
    >
      <div
        className={cn(
          "flex pt-8 pb-6",
          collapsed ? "flex-col items-center gap-4" : "items-center justify-between pr-4 pl-6",
        )}
      >
        <Link to="/dashboard" aria-label="Clipyard overview">
          {collapsed ? <img src="/icon.svg" alt="" width={30} height={30} /> : <Logo size={30} />}
        </Link>
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Open the sidebar" : "Fold the sidebar"}
          title={collapsed ? "Open the sidebar" : "Fold the sidebar"}
          className="text-muted-foreground hover:text-foreground transition-editorial rounded-lg p-1.5 hover:bg-white/[0.04]"
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      <div className={cn("flex gap-2", collapsed ? "flex-col items-center" : "px-4")}>
        <button
          type="button"
          onClick={openPalette}
          title="Search (Ctrl K)"
          aria-label="Search"
          className={cn(
            "hair text-muted-foreground hover:text-foreground transition-editorial flex items-center bg-black/20 text-[13px] backdrop-blur",
            collapsed ? "h-9 w-9 justify-center" : "flex-1 justify-between px-3 py-2",
          )}
        >
          {collapsed ? (
            <Search size={15} />
          ) : (
            <>
              Search
              <kbd className="text-[11px] opacity-70">Ctrl K</kbd>
            </>
          )}
        </button>
        <Link
          to="/idea"
          aria-label="New idea"
          title="New idea"
          className="bg-lime transition-editorial grid h-9 w-9 place-items-center rounded-lg text-white hover:brightness-110"
        >
          <Plus size={17} />
        </Link>
      </div>

      <nav className={cn("flex flex-col gap-0.5 py-5", collapsed ? "px-2" : "px-4")}>
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            title={collapsed ? label : undefined}
            aria-label={collapsed ? label : undefined}
            className={cn(navItemClass(pathname === to), collapsed && folded)}
          >
            <Icon size={17} className="shrink-0" />
            {collapsed ? null : label}
          </Link>
        ))}
      </nav>

      <div className={cn("flex-1 overflow-y-auto pb-2", collapsed ? "px-2" : "px-4")}>
        {collapsed ? null : (
          <div className="px-3 pt-1 pb-1">
            <Label>Channels</Label>
          </div>
        )}
        <button
          type="button"
          onClick={() => setScope("all")}
          title={`All channels · ${channels.length}`}
          className={cn(
            navItemClass(scope === "all"),
            collapsed ? cn(folded, "h-9 w-9 text-[11px]") : "w-full justify-between text-left text-[13px]",
          )}
        >
          {collapsed ? (
            "All"
          ) : (
            <>
              <span className="flex items-center gap-2">
                <span className="hair inline-block h-[7px] w-[7px] rounded-full" />
                All channels
              </span>
              <span className="text-[12px] tabular-nums opacity-70">{channels.length}</span>
            </>
          )}
        </button>

        <ChannelGroup
          title="YouTube"
          icon={Youtube}
          channels={youtube}
          unit="subscribers"
          addLabel="Add a YouTube channel"
          platform="youtube"
        />
        <ChannelGroup
          title="TikTok"
          icon={Music2}
          channels={tiktok}
          unit="followers"
          addLabel="Add a TikTok account"
          platform="tiktok"
        />
      </div>

      {collapsed ? null : (
        <div className="hair-t mx-4 px-2 py-5">
          <UserMenu />
        </div>
      )}
    </aside>
  );
}

// ── Phone ───────────────────────────────────────────────────────────────────

function MobileAccountMenu() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More"
        className="hair text-muted-foreground transition-editorial px-2.5 py-1 text-[12px]"
      >
        More
      </button>
      {open ? (
        <div className="card absolute right-0 z-40 mt-2 w-[230px] p-3" onClick={() => setOpen(false)}>
          <div className="mb-3 flex flex-col gap-0.5">
            {MOBILE_MORE.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className={navItemClass(false)}>
                <Icon size={16} />
                {label}
              </Link>
            ))}
          </div>
          <div className="hair-t px-2 pt-3" onClick={(e) => e.stopPropagation()}>
            <UserMenu />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function MobileBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { scope, setScope, channels } = useScope();
  const openPalette = useOpenPalette();
  const youtube = channels.filter((c) => c.platform === "youtube");
  const tiktok = channels.filter((c) => c.platform === "tiktok");

  return (
    <>
      <div className="fixed top-0 right-0 left-0 z-30 flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--background)]/85 px-4 py-3 backdrop-blur lg:hidden">
        <Link to="/dashboard" aria-label="Clipyard overview">
          <Logo size={24} />
        </Link>
        <div className="flex items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="hair bg-raised text-foreground max-w-[110px] px-2 py-1 text-[12px]"
            aria-label="Filter by channel"
          >
            <option value="all">All channels</option>
            {youtube.length > 0 ? (
              <optgroup label="YouTube">
                {youtube.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.handle}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {tiktok.length > 0 ? (
              <optgroup label="TikTok">
                {tiktok.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.handle}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          <button
            type="button"
            onClick={openPalette}
            aria-label="Search"
            className="hair text-muted-foreground px-2.5 py-1 text-[12px]"
          >
            Find
          </button>
          <Link
            to="/idea"
            aria-label="New idea"
            className="bg-lime rounded-lg px-2.5 py-0.5 text-[16px] leading-6 text-white"
          >
            +
          </Link>
          <MobileAccountMenu />
        </div>
      </div>

      <nav className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-5 border-t border-[var(--border)] bg-[var(--background)]/90 backdrop-blur lg:hidden">
        {MOBILE_NAV.map(({ to, label, icon: Icon }) => {
          const active = pathname === to;
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                "transition-editorial flex flex-col items-center gap-1 py-2 text-[11px]",
                active ? "text-lime font-medium" : "text-muted-foreground",
              )}
            >
              <Icon size={17} />
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
