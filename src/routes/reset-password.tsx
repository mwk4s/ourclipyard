import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui-kit";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Set a new password — Clipyard" },
      { name: "description", content: "Choose a new password for your Clipyard account." },
      { property: "og:title", content: "Set a new password — Clipyard" },
      { property: "og:description", content: "Choose a new password for your Clipyard account." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Both passwords need to match.");
      return;
    }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setDone(true);
    setTimeout(() => void navigate({ to: "/dashboard", replace: true }), 900);
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="hair bg-surface w-full max-w-[380px] p-6">
        <div className="display text-[15px] font-semibold tracking-[0.22em]">CLIPYARD</div>
        <h1 className="display mt-4 text-[24px] font-semibold tracking-[-0.02em]">New password</h1>

        {done ? (
          <p className="text-muted-foreground mt-4 text-[13px]">
            Password updated. Taking you to the dashboard…
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>New password</Label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="hair bg-raised text-foreground focus:border-lime w-full rounded-[2px] px-3 py-2 text-[14px] outline-none"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Confirm password</Label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="hair bg-raised text-foreground focus:border-lime w-full rounded-[2px] px-3 py-2 text-[14px] outline-none"
              />
            </div>
            {error ? (
              <p className="text-danger text-[12.5px]" role="alert">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy}
              className="bg-lime text-background transition-editorial w-full rounded-[2px] px-4 py-2.5 text-[13px] font-medium hover:opacity-85 disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
