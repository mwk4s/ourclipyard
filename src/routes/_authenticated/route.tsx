import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ChannelScopeProvider } from "@/components/channel-scope";
import { AppSidebar, MobileBar, SidebarProvider, useSidebar } from "@/components/AppSidebar";
import { CommandPaletteProvider } from "@/components/CommandPalette";
import { OPERATOR } from "@/lib/legal";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/login", search: { redirect: location.pathname } });
    }
    return { user: data.user };
  },
  pendingComponent: AuthPending,
  component: AuthenticatedLayout,
});

function AuthPending() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="text-muted-foreground text-[13px]">Checking session…</div>
    </div>
  );
}

function AuthenticatedLayout() {
  return (
    <ChannelScopeProvider>
      <CommandPaletteProvider>
        <SidebarProvider>
          <div className="relative min-h-screen w-full overflow-x-hidden">
            {/* Dusk mountains behind the top of every page, fading into the background. */}
            <div aria-hidden className="hero-art pointer-events-none absolute inset-x-0 top-0 h-[340px]" />
            <AppSidebar />
            <MobileBar />
            <Main />
          </div>
        </SidebarProvider>
      </CommandPaletteProvider>
    </ChannelScopeProvider>
  );
}

/** The page area: takes the room the sidebar gives up when it's folded. */
function Main() {
  const { collapsed } = useSidebar();
  return (
    <main
      className={cn(
        "relative px-4 pt-24 pb-28 transition-[margin] duration-200 sm:px-6 lg:px-12 lg:pt-16 lg:pb-12",
        collapsed ? "lg:ml-[76px]" : "lg:ml-[240px]",
      )}
    >
      <div className={cn("mx-auto", collapsed ? "max-w-[1480px]" : "max-w-[1180px]")}>
        <Outlet />
        <footer className="text-muted-foreground mt-20 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border)] pt-6 text-[12px]">
          <span>© {new Date().getFullYear()} Clipyard</span>
          <Link to="/privacy" className="hover:text-foreground transition-editorial">
            Privacy policy
          </Link>
          <Link to="/terms" className="hover:text-foreground transition-editorial">
            Terms of service
          </Link>
          <a href={`mailto:${OPERATOR.email}`} className="hover:text-foreground transition-editorial">
            {OPERATOR.email}
          </a>
        </footer>
      </div>
    </main>
  );
}
