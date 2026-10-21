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
      <div className="text-muted-foreground text-[11px] tracking-[0.18em] uppercase">
        Checking session
      </div>
    </div>
  );
}

function AuthenticatedLayout() {
  return (
    <ChannelScopeProvider>
      <CommandPaletteProvider>
        <div className="min-h-screen w-full">
          <AppSidebar />
          <MobileBar />
          <main className="px-4 pt-20 pb-24 sm:px-6 lg:ml-[220px] lg:px-10 lg:pt-10 lg:pb-20">
            <div className="mx-auto max-w-[1240px]">
              <Outlet />
            </div>
          </main>
        </div>
      </CommandPaletteProvider>
    </ChannelScopeProvider>
  );
}
