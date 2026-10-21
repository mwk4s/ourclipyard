import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Label, Logo } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { normalizeUsername, usernameToEmail } from "@/lib/username";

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

  const [username, setUsername] = useState("");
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
    const handle = normalizeUsername(username);
    if (!handle) {
      setError("Enter your username.");
      return;
    }
    setBusy(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: usernameToEmail(handle),
      password,
    });
    setBusy(false);
    if (signInError) {
      const message = signInError.message.toLowerCase();
      if (message.includes("invalid login")) {
        setError("That username and password combination doesn't match an account.");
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

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="text-muted-foreground text-[11px]">
          Checking session
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden px-5 py-8 sm:px-10 lg:px-16">
      <div aria-hidden className="hero-art pointer-events-none absolute inset-x-0 top-0 h-[520px]" />
      <header className="relative flex items-center justify-between">
        <Logo size={30} />
        <div className="text-muted-foreground hidden text-[13px] sm:block">Private workspace</div>
      </header>

      <main className="relative mx-auto w-full max-w-[960px] py-14">
        <div className="grid items-end gap-10 lg:grid-cols-[1fr_380px] lg:gap-16">
          <div>
            <h1 className="display text-[52px] leading-[1.02] sm:text-[76px]">Welcome back</h1>
            <p className="text-muted-foreground mt-5 max-w-[40ch] text-[15px] leading-relaxed">
              Plan, post and measure clips across YouTube and TikTok. Access is invite-only —
              accounts are created by the workspace owner.
            </p>
          </div>

          <div className="card bg-[var(--surface)]/90 p-7 backdrop-blur">
            <h2 className="display text-[30px] leading-none">Sign in</h2>

            <form onSubmit={handleSignIn} className="mt-5 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label>Username</Label>
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="hair bg-raised text-foreground focus:border-lime w-full rounded-lg px-3 py-2 text-[14px] outline-none"
                />
              </div>

              <div className="flex flex-col gap-2">
                  <Label>Password</Label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="hair bg-raised text-foreground focus:border-lime w-full rounded-lg px-3 py-2 text-[14px] outline-none"
                  />
              </div>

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
                  "bg-lime transition-editorial mt-1 w-full rounded-lg px-4 py-2.5 text-[14px] font-medium text-white",
                  busy ? "opacity-60" : "hover:brightness-110",
                )}
              >
                {busy ? "Signing in…" : "Log in"}
              </button>

              <p className="text-muted-foreground text-[12px] leading-snug">
                Forgot your password? Ask the workspace owner to reset it — accounts here have no
                email address attached.
              </p>
            </form>
          </div>
        </div>
      </main>

      <footer className="text-muted-foreground relative flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
        <span>Invite only · ourclipyard.space</span>
        <a href="/privacy" className="hover:text-foreground transition-editorial">
          Privacy
        </a>
        <a href="/terms" className="hover:text-foreground transition-editorial">
          Terms
        </a>
      </footer>
    </div>
  );
}
