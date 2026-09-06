import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { Label } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { emailToUsername } from "@/lib/username";

export function UserMenu({ className }: { className?: string }) {
  const { session, loading } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/login", replace: true });
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label>Signed in</Label>
      <div
        className="text-foreground truncate text-[12.5px]"
        title={emailToUsername(session?.user.email)}
      >
        {loading ? "…" : (emailToUsername(session?.user.email) || "Unknown account")}
      </div>
      <button
        type="button"
        onClick={signOut}
        disabled={busy}
        className="hair text-muted-foreground hover:text-foreground hover:bg-raised transition-editorial mt-1 w-full rounded-[2px] px-3 py-1.5 text-[12px] disabled:opacity-60"
      >
        {busy ? "Signing out…" : "Log out"}
      </button>
    </div>
  );
}
