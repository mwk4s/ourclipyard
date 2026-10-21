import { useEffect, useState } from "react";
import { PageHeader, SectionTitle } from "@/components/ui-kit";
import { useSeedDemoData, useWorkspace } from "@/hooks/use-workspace";
import { relativeTime, useDisconnectYoutube, useYoutubeConnections } from "@/hooks/use-youtube";
import { useIntegrationStatus, useSendTestAlert } from "@/hooks/use-integrations";
import { useSession } from "@/hooks/use-session";
import { readModelPreference, writeModelPreference, type AiModel } from "@/lib/ai-preferences";
import {
  TONES,
  readDefaultTone,
  readDefaultWeeklyTarget,
  writeDefaultTone,
  writeDefaultWeeklyTarget,
  type Tone,
} from "@/lib/preferences";
import { emailToUsername } from "@/lib/username";
import { cn } from "@/lib/utils";

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="hair-b grid gap-3 py-4 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-8">
      <div>
        <div className="text-[13.5px]">{title}</div>
        {hint ? <p className="text-muted-foreground mt-1 text-[12px]">{hint}</p> : null}
      </div>
      <div className="max-w-[420px]">{children}</div>
    </div>
  );
}

const inputCls =
  "hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--lime)]/50";

function Status({ ok, okText = "Connected", offText = "Not set up" }: { ok: boolean | undefined; okText?: string; offText?: string }) {
  if (ok === undefined) return <span className="text-muted-foreground text-[12.5px]">Checking…</span>;
  return (
    <span className="flex items-center gap-2 text-[12.5px]">
      <span className={cn("inline-block h-1.5 w-1.5 rounded-full", ok ? "bg-lime" : "bg-[var(--muted-foreground)]")} />
      <span className={ok ? "text-foreground" : "text-muted-foreground"}>{ok ? okText : offText}</span>
    </span>
  );
}

export function SettingsPage() {
  const [model, setModel] = useState<AiModel>("gemini-3.6-flash");
  const [target, setTarget] = useState(8);
  const [tone, setTone] = useState<Tone>(TONES[0]);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const seed = useSeedDemoData();
  const { session } = useSession();
  const { data: connections } = useYoutubeConnections();
  const { data: workspace } = useWorkspace();
  const { data: status } = useIntegrationStatus();
  const testAlert = useSendTestAlert();
  const disconnect = useDisconnectYoutube();
  const channels = workspace.channels;
  const connected = (connections ?? []).filter((c) => c.isConnected);
  const username = emailToUsername(session?.user.email);
  const me = workspace.members.find((m) => m.userId === session?.user.id);

  useEffect(() => {
    setModel(readModelPreference());
    setTarget(readDefaultWeeklyTarget());
    setTone(readDefaultTone());
  }, []);

  function flash(note: string) {
    setSavedNote(note);
    window.setTimeout(() => setSavedNote(null), 1800);
  }

  return (
    <div className="max-w-[880px]">
      <PageHeader title="Settings" meta="Workspace configuration" />

      <section className="mb-12">
        <SectionTitle>Account</SectionTitle>
        <Row title="Username" hint="What you type on the sign-in page.">
          <div className="hair bg-raised rounded-[2px] px-2.5 py-2 text-[13px]">{username || "…"}</div>
        </Row>
        <Row title="Role">
          <div className="text-[13px] capitalize">{me?.role ?? "member"}</div>
        </Row>
        <Row title="Password" hint="Accounts have no email, so resets happen in Supabase.">
          <p className="text-muted-foreground text-[12.5px] leading-relaxed">
            Ask the workspace owner to set a new one in Supabase (SQL Editor or Authentication →
            Users).
          </p>
        </Row>
      </section>

      <section className="mb-12">
        <SectionTitle aside={`${workspace.members.length} people`}>Workspace members</SectionTitle>
        {workspace.members.length === 0 ? (
          <Row title="Shared workspace" hint="Appears after the feature migration has run.">
            <p className="text-muted-foreground text-[12.5px]">No members found yet.</p>
          </Row>
        ) : (
          workspace.members.map((m) => (
            <Row key={m.userId} title={m.name} hint={m.userId === session?.user.id ? "You" : undefined}>
              <span className="text-muted-foreground text-[12.5px] capitalize">{m.role}</span>
            </Row>
          ))
        )}
        <p className="text-muted-foreground mt-3 text-[12px] leading-relaxed">
          Everyone here sees the same channels, topics and calendar. To add someone, create a login
          in Supabase → Authentication → Users (“Create new user”, tick Auto Confirm) as
          <span className="text-foreground"> name@ourclipyard.space</span> — they join automatically.
        </p>
      </section>

      <section className="mb-12">
        <SectionTitle aside={`${connected.length} connected`}>YouTube connections</SectionTitle>
        {connected.length === 0 ? (
          <Row
            title="No channels connected"
            hint="Open Channels and hit Connect on a channel to pull real analytics."
          >
            <p className="text-muted-foreground text-[12.5px]">Nothing connected yet.</p>
          </Row>
        ) : (
          connected.map((c) => {
            const channel = channels.find((ch) => ch.id === c.channelId);
            return (
              <Row
                key={c.channelId}
                title={`${channel?.handle ?? "Channel"} → ${c.googleChannelTitle}`}
                hint={relativeTime(c.lastSyncedAt)}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => disconnect.mutate(c.channelId)}
                    disabled={disconnect.isPending}
                    className="text-muted-foreground hover:text-foreground transition-editorial text-[12px] tracking-[0.14em] uppercase disabled:opacity-50"
                  >
                    Disconnect
                  </button>
                  {c.syncError ? (
                    <span className="text-danger text-[12.5px]">{c.syncError}</span>
                  ) : null}
                </div>
              </Row>
            );
          })
        )}
      </section>

      <section className="mb-12">
        <SectionTitle>Integrations</SectionTitle>
        <Row title="Gemini (AI)" hint="Topic ideas, clip finder, insights. Vercel: GEMINI_API_KEY">
          <Status ok={status?.gemini} />
        </Row>
        <Row
          title="YouTube login"
          hint="Connect buttons + analytics. Vercel: GOOGLE_OAUTH_CLIENT_ID and _SECRET"
        >
          <Status ok={status?.youtubeOAuth} />
        </Row>
        <Row
          title="YouTube API key"
          hint="Trending videos and competitor watch. Vercel: YOUTUBE_API_KEY"
        >
          <Status ok={status?.youtubeApiKey} />
        </Row>
        <Row
          title="TikTok auto-sync"
          hint="Needs an approved TikTok developer app. Vercel: TIKTOK_CLIENT_KEY and _SECRET"
        >
          <Status ok={status?.tiktok} offText="Manual tracking only" />
        </Row>
        <Row title="Daily jobs" hint="Nightly syncs, alerts and the Monday report. Vercel: YOUTUBE_CRON_TOKEN">
          <Status ok={status?.scheduledJobs} okText="Scheduled" />
        </Row>
        <Row title="Discord alerts" hint="Viral clips, missed targets, sync problems. Vercel: DISCORD_WEBHOOK_URL">
          <div className="flex flex-wrap items-center gap-3">
            <Status ok={status?.discord} />
            {status?.discord ? (
              <button
                type="button"
                onClick={() => testAlert.mutate()}
                disabled={testAlert.isPending}
                className="text-muted-foreground hover:text-foreground transition-editorial text-[12px] tracking-[0.14em] uppercase disabled:opacity-50"
              >
                {testAlert.isPending ? "Sending…" : "Send test alert"}
              </button>
            ) : null}
            {testAlert.data ? (
              testAlert.data.ok ? (
                <span className="text-muted-foreground text-[12px]">Sent — check Discord.</span>
              ) : (
                <span className="text-danger text-[12px]">{testAlert.data.error}</span>
              )
            ) : null}
          </div>
        </Row>
        <p className="text-muted-foreground mt-3 text-[12px] leading-relaxed">
          After adding or changing a key in Vercel, open Deployments → ⋯ → Redeploy so it takes
          effect.
        </p>
      </section>

      <section className="mb-12">
        <SectionTitle>AI model</SectionTitle>
        <Row title="Model" hint="Saved in this browser.">
          <select
            value={model}
            onChange={(e) => {
              const next = e.target.value as AiModel;
              setModel(next);
              writeModelPreference(next);
              flash("Model saved");
            }}
            className={inputCls}
          >
            <option value="gemini-3.6-flash">gemini-3.6-flash</option>
            <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview</option>
          </select>
        </Row>
      </section>

      <section className="mb-12">
        <SectionTitle aside={savedNote ?? "Saved automatically in this browser"}>Defaults</SectionTitle>
        <Row title="Default weekly target" hint="Pre-filled when you add a channel.">
          <input
            type="number"
            value={target}
            min={1}
            max={50}
            onChange={(e) => {
              const next = Number(e.target.value);
              setTarget(next);
              if (next >= 1) {
                writeDefaultWeeklyTarget(next);
                flash("Target saved");
              }
            }}
            className={inputCls}
          />
        </Row>
        <Row title="Default tone" hint="Pre-selected in Generate topics.">
          <select
            value={tone}
            onChange={(e) => {
              const next = e.target.value as Tone;
              setTone(next);
              writeDefaultTone(next);
              flash("Tone saved");
            }}
            className={inputCls}
          >
            {TONES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Row>
      </section>

      <section className="mb-12">
        <SectionTitle>Demo data</SectionTitle>
        <Row
          title="Load demo data"
          hint="Adds a sample channel with 30 days of stats, topics and posted clips to the workspace."
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => seed.mutate()}
              disabled={seed.isPending}
              className="hair text-foreground transition-editorial hover:bg-raised px-3.5 py-2 text-[13px] disabled:opacity-50"
            >
              {seed.isPending ? "Loading…" : "Load demo data"}
            </button>
            {seed.isSuccess ? (
              <span className="text-muted-foreground text-[12px] tracking-[0.14em] uppercase">Loaded</span>
            ) : null}
            {seed.isError ? <span className="text-danger text-[12.5px]">Could not load demo data.</span> : null}
          </div>
        </Row>
      </section>
    </div>
  );
}
