import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ChannelScopeProvider } from "@/components/channel-scope";
import { AppSidebar, MobileBar } from "@/components/AppSidebar";
import { CommandPaletteProvider } from "@/components/CommandPalette";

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
        <div className="relative min-h-screen w-full overflow-x-hidden">
          {/* Dusk mountains behind the top of every page, fading into the background. */}
          <div aria-hidden className="hero-art pointer-events-none absolute inset-x-0 top-0 h-[340px]" />
          <AppSidebar />
          <MobileBar />
          <main className="relative px-4 pt-24 pb-28 sm:px-6 lg:ml-[240px] lg:px-12 lg:pt-16 lg:pb-20">
            <div className="mx-auto max-w-[1180px]">
              <Outlet />
            </div>
          </main>
        </div>
      </CommandPaletteProvider>
    </ChannelScopeProvider>
  );
}
