import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui-kit";
import { cn } from "@/lib/utils";

type Search = { redirect?: string | undefined };

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — Clipyard" },
      {
        name: "description",
        content: "Sign in to Clipyard to plan and schedule clips across your channels.",
      },
      { property: "og:title", content: "Sign in — Clipyard" },
      { property: "og:description", content: "Sign in to your Clipyard workspace." },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): Search => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),
  component: LoginPage,
});

function safePath(value: string | undefined): string {
  if (!value) return "/dashboard";
  if (!value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  if (value === "/login") return "/dashboard";
  return value;
}

function LoginPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const { redirect } = Route.useSearch();
  const target = safePath(redirect);

  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) {
        void navigate({ to: target, replace: true });
        return;
      }
      setChecking(false);
    });
    return () => {
      active = false;
    };
  }, [navigate, target]);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (signInError) {
      const message = signInError.message.toLowerCase();
      if (message.includes("invalid login")) {
        setError("That email and password combination doesn't match an account.");
      } else if (message.includes("email not confirmed")) {
        setError("This account hasn't been confirmed yet. Check the invite email first.");
      } else if (message.includes("rate limit") || message.includes("too many")) {
        setError("Too many attempts. Wait a minute and try again.");
      } else {
        setError(signInError.message);
      }
      return;
    }
    await router.invalidate();
    void navigate({ to: target, replace: true });
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setNotice("If that address has an account, a reset link is on its way.");
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="text-muted-foreground text-[11px] tracking-[0.18em] uppercase">
          Checking session
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col justify-between px-5 py-8 sm:px-10 lg:px-16">
      <header className="flex items-baseline justify-between">
        <div>
          <div className="display text-[15px] font-semibold tracking-[0.22em]">CLIPYARD</div>
          <div className="text-muted-foreground mt-1 text-[11px] tracking-[0.14em] uppercase">
            Clip planning
          </div>
        </div>
        <div className="text-muted-foreground text-[11px] tracking-[0.14em] uppercase">
          Private workspace
        </div>
      </header>

      <main className="mx-auto w-full max-w-[900px] py-14">
        <div className="grid gap-10 lg:grid-cols-[1fr_360px] lg:gap-16">
          <div className="hidden lg:block">
            <h1 className="display text-[52px] leading-[0.95] font-semibold tracking-[-0.03em]">
              {mode === "signin" ? "Sign in" : "Reset access"}
            </h1>
            <p className="text-muted-foreground mt-5 max-w-[38ch] text-[14px] leading-relaxed">
              Access is invite-only. Accounts are created by the workspace owner — there is no
              public registration.
            </p>
          </div>

          <div className="hair bg-surface p-6">
            <h2 className="display text-[22px] font-semibold tracking-[-0.02em] lg:hidden">
              {mode === "signin" ? "Sign in" : "Reset access"}
            </h2>

            <form
              onSubmit={mode === "signin" ? handleSignIn : handleForgot}
              className="mt-5 flex flex-col gap-4 lg:mt-0"
            >
              <div className="flex flex-col gap-2">
                <Label>Email</Label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="hair bg-raised text-foreground focus:border-lime w-full rounded-[2px] px-3 py-2 text-[14px] outline-none"
                />
              </div>

              {mode === "signin" ? (
                <div className="flex flex-col gap-2">
                  <Label>Password</Label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="hair bg-raised text-foreground focus:border-lime w-full rounded-[2px] px-3 py-2 text-[14px] outline-none"
                  />
                </div>
              ) : null}

              {error ? (
                <p className="text-danger text-[12.5px] leading-snug" role="alert">
                  {error}
                </p>
              ) : null}
              {notice ? (
                <p className="text-muted-foreground text-[12.5px] leading-snug">{notice}</p>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                className={cn(
                  "bg-lime text-background transition-editorial mt-1 w-full rounded-[2px] px-4 py-2.5 text-[13px] font-medium tracking-[0.02em]",
                  busy ? "opacity-60" : "hover:opacity-85",
                )}
              >
                {busy
                  ? mode === "signin"
                    ? "Signing in…"
                    : "Sending…"
                  : mode === "signin"
                    ? "Log in"
                    : "Send reset link"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode(mode === "signin" ? "forgot" : "signin");
                  setError(null);
                  setNotice(null);
                }}
                className="text-muted-foreground hover:text-foreground transition-editorial self-start text-[12px]"
              >
                {mode === "signin" ? "Forgot your password?" : "Back to sign in"}
              </button>
            </form>
          </div>
        </div>
      </main>

      <footer className="text-muted-foreground text-[11px] tracking-[0.1em] uppercase">
        Invite only · v0.1
      </footer>
    </div>
  );
}
