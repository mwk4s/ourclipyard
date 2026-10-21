import { Link, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useScope } from "@/components/channel-scope";
import { ChannelDot, Label, Logo } from "@/components/ui-kit";
import { compact } from "@/lib/format";
import { UserMenu } from "@/components/UserMenu";
import { useOpenPalette } from "@/components/CommandPalette";

const NAV = [
  { to: "/dashboard", label: "Overview" },
  { to: "/youtube", label: "YouTube" },
  { to: "/tiktok", label: "TikTok" },
  { to: "/topics", label: "Topics" },
  { to: "/calendar", label: "Calendar" },
  { to: "/insights", label: "Insights" },
  { to: "/channels", label: "Channels" },
  { to: "/settings", label: "Settings" },
] as const;

/** The five pages that fit the phone's bottom bar; the rest live in the account menu. */
const MOBILE_NAV = NAV.slice(0, 5);
const MOBILE_MORE = NAV.slice(5);

function navItemClass(active: boolean): string {
  return cn(
    "transition-editorial flex items-center rounded-lg px-3 py-2 text-[14px]",
    active
      ? "bg-[var(--accent-soft)] text-lime font-medium"
      : "text-muted-foreground hover:text-foreground hover:bg-white/[0.04]",
  );
}

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { scope, setScope, channels } = useScope();
  const openPalette = useOpenPalette();

  return (
    <aside className="fixed top-0 bottom-0 left-0 z-20 hidden w-[240px] flex-col lg:flex">
      <div className="px-6 pt-8 pb-6">
        <Link to="/dashboard" aria-label="Clipyard overview">
          <Logo size={30} />
        </Link>
      </div>

      <div className="flex gap-2 px-4">
        <button
          type="button"
          onClick={openPalette}
          className="hair text-muted-foreground hover:text-foreground transition-editorial flex flex-1 items-center justify-between bg-black/20 px-3 py-2 text-[13px] backdrop-blur"
        >
          Search
          <kbd className="text-[11px] opacity-70">Ctrl K</kbd>
        </button>
        <Link
          to="/idea"
          aria-label="New idea"
          title="New idea"
          className="bg-lime transition-editorial grid w-9 place-items-center rounded-lg text-[18px] text-white hover:brightness-110"
        >
          +
        </Link>
      </div>

      <nav className="flex flex-col gap-0.5 px-4 py-5">
        {NAV.map((item) => (
          <Link key={item.to} to={item.to} className={navItemClass(pathname === item.to)}>
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="px-7 pt-2 pb-2">
        <Label>Channels</Label>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-2">
        <button
          type="button"
          onClick={() => setScope("all")}
          className={cn(navItemClass(scope === "all"), "w-full justify-between text-left text-[13px]")}
        >
          <span className="flex items-center gap-2">
            <span className="hair inline-block h-[7px] w-[7px] rounded-full" />
            All channels
          </span>
          <span className="text-[12px] tabular-nums opacity-70">{channels.length}</span>
        </button>

        {channels.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setScope(c.id)}
            className={cn(navItemClass(scope === c.id), "w-full justify-between gap-2 text-left text-[13px]")}
          >
            <span className="flex min-w-0 items-center gap-2">
              <ChannelDot color={c.color} />
              <span className="truncate">{c.handle}</span>
            </span>
            <span className="text-[12px] tabular-nums opacity-70">{compact(c.subscribers)}</span>
          </button>
        ))}
      </div>

      <div className="hair-t mx-4 px-2 py-5">
        <UserMenu />
      </div>
    </aside>
  );
}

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
            {MOBILE_MORE.map((item) => (
              <Link key={item.to} to={item.to} className={navItemClass(false)}>
                {item.label}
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
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.handle}
              </option>
            ))}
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
        {MOBILE_NAV.map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "transition-editorial flex flex-col items-center gap-1 py-2.5 text-[11.5px]",
                active ? "text-lime font-medium" : "text-muted-foreground",
              )}
            >
              <span className={cn("h-1 w-1 rounded-full", active ? "bg-lime" : "bg-transparent")} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
