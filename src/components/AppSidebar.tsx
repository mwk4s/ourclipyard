import { Link, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useScope } from "@/components/channel-scope";
import { ChannelDot, Label } from "@/components/ui-kit";
import { compact } from "@/lib/format";
import { UserMenu } from "@/components/UserMenu";
import { useOpenPalette } from "@/components/CommandPalette";

const NAV = [
  { to: "/dashboard", label: "Overview" },
  { to: "/topics", label: "Topics" },
  { to: "/channels", label: "Channels" },
  { to: "/calendar", label: "Calendar" },
  { to: "/insights", label: "Insights" },
  { to: "/settings", label: "Settings" },
] as const;

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { scope, setScope, channels } = useScope();
  const openPalette = useOpenPalette();

  return (
    <aside className="bg-surface fixed top-0 bottom-0 left-0 hidden w-[220px] flex-col border-r border-[var(--border)] lg:flex">
      <div className="hair-b px-5 py-5">
        <Link to="/dashboard" className="display block text-[15px] font-semibold tracking-[0.22em]">
          CLIPYARD
        </Link>
        <div className="text-muted-foreground mt-1 text-[11px] tracking-[0.14em] uppercase">
          Clip planning
        </div>
      </div>

      <div className="flex gap-2 px-4 pt-4">
        <button
          type="button"
          onClick={openPalette}
          className="hair text-muted-foreground hover:text-foreground transition-editorial flex flex-1 items-center justify-between rounded-[2px] px-2.5 py-1.5 text-[12px]"
        >
          Search
          <kbd className="text-[10.5px] tracking-[0.08em] opacity-70">Ctrl K</kbd>
        </button>
        <Link
          to="/idea"
          aria-label="New idea"
          title="New idea"
          className="bg-lime text-background transition-editorial grid w-8 place-items-center rounded-[2px] text-[16px] font-medium hover:opacity-85"
        >
          +
        </Link>
      </div>

      <nav className="flex flex-col px-2 py-4">
        {NAV.map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "transition-editorial group flex items-center gap-2 px-3 py-2 text-[13.5px]",
                active
                  ? "text-foreground bg-raised"
                  : "text-muted-foreground hover:text-foreground hover:bg-raised/60",
              )}
            >
              <span
                className={cn("h-[14px] w-[2px] shrink-0", active ? "bg-lime" : "bg-transparent")}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="hair-t mx-2 mt-2 px-3 pt-4">
        <Label>Channels</Label>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        <button
          type="button"
          onClick={() => setScope("all")}
          className={cn(
            "transition-editorial flex w-full items-center justify-between px-3 py-2 text-left text-[13px]",
            scope === "all"
              ? "text-foreground bg-raised"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span className="flex items-center gap-2">
            <span className="hair inline-block h-[7px] w-[7px] rounded-full" />
            All channels
          </span>
          <span className="text-[11px] tabular-nums">{channels.length}</span>
        </button>

        {channels.map((c) => {
          const active = scope === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setScope(c.id)}
              className={cn(
                "transition-editorial flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px]",
                active
                  ? "text-foreground bg-raised"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <ChannelDot color={c.color} />
                <span className="truncate">{c.handle}</span>
              </span>
              <span className="text-[11px] tabular-nums opacity-70">
                {compact(c.subscribers)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="hair-t px-5 py-4">
        <UserMenu />
      </div>
    </aside>
  );
}

function MobileUserMenu() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Account"
        className="hair bg-raised text-muted-foreground transition-editorial rounded-[2px] px-2 py-1 text-[11px] tracking-[0.1em] uppercase"
      >
        Account
      </button>
      {open ? (
        <div className="hair bg-surface absolute right-0 z-40 mt-2 w-[220px] p-4">
          <UserMenu />
        </div>
      ) : null}
    </div>
  );
}

export function MobileBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { scope, setScope, channelById, channels } = useScope();
  const openPalette = useOpenPalette();

  return (
    <>
      <div className="bg-surface fixed top-0 right-0 left-0 z-30 flex items-center justify-between border-b border-[var(--border)] px-4 py-3 lg:hidden">
        <Link to="/dashboard" className="display text-[13px] font-semibold tracking-[0.22em]">
          CLIPYARD
        </Link>
        <div className="flex items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="hair bg-raised text-foreground max-w-[112px] rounded-[2px] px-2 py-1 text-[12px]"
            aria-label="Filter by channel"
          >
            <option value="all">All channels</option>
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.handle}
              </option>
            ))}
          </select>
          {scope !== "all" && channelById(scope) ? (
            <ChannelDot color={channelById(scope)!.color} />
          ) : null}
          <button
            type="button"
            onClick={openPalette}
            aria-label="Search"
            className="hair bg-raised text-muted-foreground rounded-[2px] px-2 py-1 text-[11px] tracking-[0.1em] uppercase"
          >
            Find
          </button>
          <Link
            to="/idea"
            aria-label="New idea"
            className="bg-lime text-background rounded-[2px] px-2 py-0.5 text-[15px] leading-5 font-medium"
          >
            +
          </Link>
          <MobileUserMenu />
        </div>
      </div>

      <nav className="bg-surface fixed right-0 bottom-0 left-0 z-30 grid grid-cols-6 border-t border-[var(--border)] lg:hidden">
        {NAV.map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "transition-editorial flex flex-col items-center gap-1 py-2.5 text-[10px] tracking-[0.1em] uppercase",
                active ? "text-foreground" : "text-muted-foreground",
              )}
            >
              <span className={cn("h-[2px] w-4", active ? "bg-lime" : "bg-transparent")} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
