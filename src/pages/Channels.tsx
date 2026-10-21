import { useEffect, useRef, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { type Channel, type Platform } from "@/lib/db";
import { useAddChannel, useDeleteChannel, useWorkspace } from "@/hooks/use-workspace";
import {
  ChannelDot,
  Chip,
  EmptyWorkspace,
  Label,
  PageHeader,
  PlatformTag,
  ProgressBar,
  SectionTitle,
  Score,
  Sparkline,
  Thumb,
  buttonSecondary,
} from "@/components/ui-kit";
import { TikTokBlock } from "@/components/TikTokBlock";
import { TrendChart, YouTubeLinkFix } from "@/components/DashboardParts";
import {
  useIntegrationStatus,
  useRefreshAllChannels,
  useTikTokConnections,
} from "@/hooks/use-integrations";
import { youtubeThumbnail } from "@/lib/links";
import { readDefaultWeeklyTarget } from "@/lib/preferences";
import type { ChannelsSearch } from "@/lib/search-params";
import { compact, full, shortDate } from "@/lib/format";
import { useScope } from "@/components/channel-scope";
import {
  relativeTime,
  useConnectionFor,
  useDisconnectYoutube,
  useRefreshYouTube,
  useStartYoutubeConnect,
  useSyncChannel,
  useYoutubeConnections,
  youtubeConnectionsKey,
} from "@/hooks/use-youtube";
import { cn } from "@/lib/utils";
import { PostingHeatmap } from "@/components/PostingHeatmap";
import { looksLikeSameChannel } from "@/lib/connection-match";
import { ACCURACY_MIN_TOPICS, predictionAccuracy } from "@/lib/analytics-derive";

const COLOR_CHOICES = ["#5B8DEF", "#62B6FF", "#FF8A5B", "#A78BFA", "#4ADE80", "#F472B6"];

const textBtn =
  "text-muted-foreground hover:text-foreground transition-editorial text-[12px] disabled:opacity-50";

const linkCls = "text-[var(--lime)] hover:opacity-80 transition-editorial text-[12.5px] underline";

/** True when the app is rendered inside an iframe (e.g. the preview frame). */
function useIsFramed(): boolean {
  const [framed, setFramed] = useState(false);
  useEffect(() => {
    setFramed(window.self !== window.top);
  }, []);
  return framed;
}

interface ConnectFlow {
  connect: (channelId: string) => Promise<void>;
  error: string | null;
  fallbackUrl: string | null;
  isPending: boolean;
}

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 120_000;

/** Opens the Google consent screen for one channel in a new tab, never in this frame. */
function useConnectFlow(): ConnectFlow {
  const start = useStartYoutubeConnect();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const timers = useRef<{ interval?: ReturnType<typeof setInterval>; timeout?: ReturnType<typeof setTimeout> }>({});

  function stopPolling(): void {
    if (timers.current.interval) clearInterval(timers.current.interval);
    if (timers.current.timeout) clearTimeout(timers.current.timeout);
    timers.current = {};
  }

  useEffect(() => stopPolling, []);

  function startPolling(channelId: string): void {
    stopPolling();
    timers.current.interval = setInterval(() => {
      void queryClient
        .invalidateQueries({ queryKey: youtubeConnectionsKey })
        .then(() => {
          const rows = queryClient.getQueryData<{ channelId: string; isConnected: boolean }[]>(
            youtubeConnectionsKey,
          );
          if (rows?.some((row) => row.channelId === channelId && row.isConnected)) stopPolling();
        });
    }, POLL_INTERVAL_MS);
    timers.current.timeout = setTimeout(stopPolling, POLL_TIMEOUT_MS);
  }

  async function connect(channelId: string): Promise<void> {
    setError(null);
    setFallbackUrl(null);
    try {
      const result = await start.mutateAsync(channelId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Inside a preview frame the browser can route window.open back into the
      // frame, where Google refuses to render. Always hand the user a real link.
      const framed = window.self !== window.top;
      const opened = framed ? null : window.open(result.url, "_blank", "noopener,noreferrer");
      if (!opened) setFallbackUrl(result.url);
      startPolling(channelId);
    } catch {
      setError("Could not start the connection. Try again.");
    }
  }

  return { connect, error, fallbackUrl, isPending: start.isPending };
}

/** Manual escape hatch link, in the existing muted + lime language. */
function ConnectFallback({ url }: { url: string | null }) {
  if (!url) return null;
  return (
    <span className="text-muted-foreground text-[12.5px]">
      Ready —{" "}
      <a href={url} target="_blank" rel="noopener" className={linkCls}>
        Open Google sign-in
      </a>
    </span>
  );
}



/** "refreshed 2h ago" for the no-sign-in Refresh. */
function refreshedLabel(channel: Channel): string {
  return channel.youtubeRefreshedAt
    ? relativeTime(channel.youtubeRefreshedAt).replace(/^synced/, "refreshed")
    : "Not refreshed yet";
}

function ConnectionBlock({ channel }: { channel: Channel }) {
  const connection = useConnectionFor(channel.id);
  const { connect, error, fallbackUrl, isPending } = useConnectFlow();
  const framed = useIsFramed();
  const sync = useSyncChannel();
  const disconnect = useDisconnectYoutube();
  const refresh = useRefreshYouTube();
  const { data: status } = useIntegrationStatus();
  const [confirming, setConfirming] = useState(false);

  const syncMessage = sync.data && !sync.data.ok ? sync.data.error : null;

  if (!connection?.isConnected) {
    const result = refresh.data;
    return (
      <div className="hair-b px-5 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <Label>YouTube</Label>
          <span className="text-muted-foreground text-[12.5px]">{refreshedLabel(channel)}</span>
          <button
            type="button"
            onClick={() => refresh.mutate(channel.id)}
            disabled={refresh.isPending}
            className={textBtn}
          >
            {refresh.isPending ? "Refreshing…" : "Refresh"}
          </button>
          {/* Google sign-in only adds watch time and retention, and only once it's set up. */}
          {status?.youtubeOAuth ? (
            <button
              type="button"
              onClick={() => void connect(channel.id)}
              disabled={isPending}
              className={textBtn}
            >
              {isPending ? "Opening…" : "Sign in with Google for full analytics"}
            </button>
          ) : null}
          {framed && status?.youtubeOAuth ? (
            <span className="text-muted-foreground text-[12.5px]">
              Opens in a new tab — Google sign-in can&apos;t run inside a preview frame.
            </span>
          ) : null}
          <ConnectFallback url={fallbackUrl} />
          {error ? <span className="text-danger text-[12.5px]">{error}</span> : null}
        </div>
        {result && !result.ok ? (
          <p className="text-danger mt-2 text-[12.5px]">{result.error}</p>
        ) : result?.ok ? (
          <p className="text-muted-foreground mt-2 text-[12.5px]">
            Updated — {result.videos} recent videos read.
          </p>
        ) : null}
        {result && !result.ok && result.error.includes("YouTube link") ? (
          <YouTubeLinkFix
            channelId={channel.id}
            onSaved={() => refresh.mutate(channel.id)}
            className="mt-3"
          />
        ) : null}
      </div>
    );
  }


  return (
    <div className="hair-b px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Label>YouTube</Label>
        <span className="text-muted-foreground text-[12.5px]">
          {connection.googleChannelTitle} · {relativeTime(connection.lastSyncedAt)}
        </span>
        <button
          type="button"
          onClick={() => sync.mutate({ channelId: channel.id })}
          disabled={sync.isPending}
          className={textBtn}
        >
          {sync.isPending ? "Syncing…" : "Sync now"}
        </button>
        <button
          type="button"
          onClick={() => void connect(channel.id)}
          disabled={isPending}
          className={textBtn}
        >
          {isPending ? "Opening…" : "Reconnect"}
        </button>
        {confirming ? (
          <>
            <button
              type="button"
              onClick={() => {
                disconnect.mutate(channel.id);
                setConfirming(false);
              }}
              className="text-danger transition-editorial text-[12px]"
            >
              Confirm disconnect
            </button>
            <button type="button" onClick={() => setConfirming(false)} className={textBtn}>
              Keep
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className={textBtn}>
            Disconnect
          </button>
        )}
      </div>
      {!looksLikeSameChannel(channel.handle, connection.googleChannelTitle) ? (
        <p className="text-muted-foreground mt-2 text-[12.5px]">
          Connected as {connection.googleChannelTitle} — is that the right channel?
        </p>
      ) : null}
      <ConnectFallback url={fallbackUrl} />
      {connection.syncError || syncMessage ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="text-danger text-[12.5px]">{connection.syncError ?? syncMessage}</span>
          <button type="button" onClick={() => void connect(channel.id)} className={textBtn}>
            Reconnect
          </button>
        </div>
      ) : null}
    </div>
  );
}

function DetailPanel({ channel, onClose }: { channel: Channel; onClose: () => void }) {
  const { data } = useWorkspace();
  const recent = data.clips.filter((c) => c.channelId === channel.id);
  const queue = data.topics.filter((t) => t.channelId === channel.id && t.column !== "posted");
  const subsSeries = channel.subsHistory.map((v, i) => ({ i, subs: v }));
  const retentionSeries = channel.avgViewPctHistory.map((v, i) => ({ i, pct: v }));
  const viewsSeries = channel.history.map((v, i) => ({ i, subs: v }));
  const isTikTok = channel.platform === "tiktok";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose}>
      <div
        className="bg-surface h-full w-full max-w-[560px] overflow-y-auto border-l border-[var(--border)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hair-b flex items-start justify-between gap-4 px-5 py-5">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2">
              <ChannelDot color={channel.color} />
              <Label>{channel.niche}</Label>
            </div>
            <h2 className="display truncate text-2xl font-semibold">{channel.name}</h2>
            <p className="text-muted-foreground mt-1 text-[12.5px]">{channel.url}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-editorial shrink-0 text-[12px]"
          >
            Close
          </button>
        </div>

        {isTikTok ? <TikTokBlock channel={channel} /> : <ConnectionBlock channel={channel} />}

        <div className="grid grid-cols-3 gap-px bg-[var(--border)]">
          {(isTikTok
            ? [
                { l: "Followers", v: compact(channel.tiktok?.followers ?? 0) },
                { l: "Likes", v: compact(channel.tiktok?.likes ?? 0) },
                { l: "This week", v: `${channel.postedThisWeek}/${channel.weeklyTarget}` },
              ]
            : [
                { l: "Subscribers", v: compact(channel.subscribers) },
                { l: "Views 30d", v: compact(channel.views30d) },
                { l: "This week", v: `${channel.postedThisWeek}/${channel.weeklyTarget}` },
              ]
          ).map((s) => (
            <div key={s.l} className="bg-surface p-4">
              <Label>{s.l}</Label>
              <div className="num mt-2 text-[30px] leading-none">{s.v}</div>
            </div>
          ))}
        </div>

        <div className="px-5 py-6">
          {isTikTok ? (
            <>
              <SectionTitle aside="30 days">Followers over time</SectionTitle>
              <TrendChart
                values={channel.tiktok?.followersHistory ?? []}
                unit="followers"
                color={channel.color}
                height={160}
                zeroBased={false}
              />
            </>
          ) : (
            <>
          <SectionTitle aside="30 days">Subscribers over time</SectionTitle>
          <div className="h-[160px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={subsSeries} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id={`g-${channel.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={channel.color} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={channel.color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="i" hide />
                <YAxis
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(v: number) => compact(v)}
                  tick={{ fill: "#8B93A5", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip
                  contentStyle={{
                    background: "#141925",
                    border: "1px solid rgba(255,255,255,0.07)",
                    borderRadius: 2,
                    fontSize: 12,
                    color: "#E8EBF2",
                  }}
                  labelFormatter={() => ""}
                  formatter={(v: number) => [full(v), "Subs"]}
                />
                <Area
                  type="monotone"
                  dataKey="subs"
                  stroke={channel.color}
                  strokeWidth={1.5}
                  fill={`url(#g-${channel.id})`}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-10">
            <SectionTitle aside="30 days">Views per day</SectionTitle>
            <div className="h-[160px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={viewsSeries} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id={`gv-${channel.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={channel.color} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={channel.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="i" hide />
                  <YAxis
                    tickFormatter={(v: number) => compact(v)}
                    tick={{ fill: "#8B93A5", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={44}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#141925",
                      border: "1px solid rgba(255,255,255,0.07)",
                      borderRadius: 2,
                      fontSize: 12,
                      color: "#E8EBF2",
                    }}
                    labelFormatter={() => ""}
                    formatter={(v: number) => [full(v), "Views"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="subs"
                    stroke={channel.color}
                    strokeWidth={1.5}
                    fill={`url(#gv-${channel.id})`}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-10">
            <SectionTitle aside="30 days">Avg. view %</SectionTitle>
            <div className="h-[110px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={retentionSeries} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <XAxis dataKey="i" hide />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v: number) => `${Math.round(v)}%`}
                    tick={{ fill: "#8B93A5", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={44}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#141925",
                      border: "1px solid rgba(255,255,255,0.07)",
                      borderRadius: 2,
                      fontSize: 12,
                      color: "#E8EBF2",
                    }}
                    labelFormatter={() => ""}
                    formatter={(v: number) => [`${v.toFixed(1)}%`, "Avg. view %"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="pct"
                    stroke="#8B93A5"
                    strokeWidth={1.5}
                    fillOpacity={0}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-10">
            <PostingHeatmap clips={recent} />
          </div>

          <div className="mt-10">
            <SectionTitle aside={`${recent.length} clips`}>Recent clips</SectionTitle>

            <ul>
              {recent.map((c) => (
                <li
                  key={c.id}
                  className="hair-b grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Thumb
                      src={c.youtubeVideoId ? youtubeThumbnail(c.youtubeVideoId) : null}
                      shape="wide"
                      alt=""
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[13px]">{c.title}</div>
                      <div className="text-muted-foreground mt-1 flex items-center gap-2 text-[11.5px]">
                        <PlatformTag platform="yt" />
                        {shortDate(c.postedAt)}
                      </div>
                    </div>
                  </div>
                  <span className="num text-[15px]" title="All-time views">
                    {compact(c.lifetimeViews)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
            </>
          )}

          <div className="mt-10">
            <SectionTitle aside={`${queue.length} queued`}>Topic queue</SectionTitle>
            <ul>
              {queue.map((t) => (
                <li
                  key={t.id}
                  className="hair-b grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13px]">{t.title}</div>
                    <div className="mt-1 flex gap-1.5">
                      <Chip>{t.column}</Chip>
                      <Chip>{shortDate(t.targetDate)}</Chip>
                    </div>
                  </div>
                  <Score value={t.hookScore} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        <DeleteChannelBlock channel={channel} onDeleted={onClose} />
      </div>
    </div>
  );
}

/** "Delete channel", with a second click to confirm. */
function DeleteChannelBlock({ channel, onDeleted }: { channel: Channel; onDeleted: () => void }) {
  const remove = useDeleteChannel();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    setError(null);
    try {
      await remove.mutateAsync(channel.id);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete that channel.");
    }
  }

  return (
    <div className="hair-t px-5 py-6">
      {confirming ? (
        <div className="rounded-xl border border-[var(--danger)]/40 p-4">
          <p className="text-[13.5px] leading-relaxed">
            Delete <strong>{channel.handle}</strong> and everything in it — its topics, videos,
            stats and TikTok tracking? This can&apos;t be undone.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void confirmDelete()}
              disabled={remove.isPending}
              className="bg-danger transition-editorial rounded-lg px-4 py-2 text-[13.5px] font-medium text-white hover:opacity-85 disabled:opacity-50"
            >
              {remove.isPending ? "Deleting…" : "Yes, delete it"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className={buttonSecondary}>
              Cancel
            </button>
          </div>
          {error ? <p className="text-danger mt-2 text-[12.5px]">{error}</p> : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="text-danger transition-editorial text-[13px] hover:opacity-80"
        >
          Delete channel
        </button>
      )}
    </div>
  );
}

const fieldCls =
  "hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-lg px-2.5 py-2 text-[13px] outline-none focus:border-[var(--lime)]/50";

function AddChannelForm({
  onClose,
  initialPlatform,
}: {
  onClose: () => void;
  initialPlatform: Platform;
}) {
  const [platform, setPlatform] = useState<Platform>(initialPlatform);
  const [color, setColor] = useState(COLOR_CHOICES[0]!);
  const [handle, setHandle] = useState("");
  const [url, setUrl] = useState("");
  const [niche, setNiche] = useState("");
  const [audience, setAudience] = useState("");
  const [clipStyle, setClipStyle] = useState("");
  const [target, setTarget] = useState(() => readDefaultWeeklyTarget());
  const [error, setError] = useState<string | null>(null);
  const addChannel = useAddChannel();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (handle.trim() === "") {
      setError("A handle is required.");
      return;
    }
    setError(null);
    try {
      await addChannel.mutateAsync({
        platform,
        handle: handle.trim(),
        channelUrl: url.trim(),
        niche: niche.trim(),
        audience: audience.trim(),
        clipStyle: clipStyle.trim(),
        weeklyTarget: target,
        accentColor: color,
      });
      onClose();
    } catch {
      setError("Could not save that channel. Try again.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:items-center">
      <form className="card w-full max-w-[520px]" onSubmit={(e) => void submit(e)}>
        <div className="hair-b px-5 py-4">
          <Label>New channel</Label>
          <h2 className="display mt-1.5 text-xl font-semibold">Add channel</h2>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label className="mb-2">Platform</Label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Platform">
              {(["youtube", "tiktok"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={platform === p}
                  onClick={() => setPlatform(p)}
                  className={cn(
                    "hair transition-editorial flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-[13.5px]",
                    platform === p
                      ? "border-[var(--lime)]/60 bg-[var(--accent-soft)] text-lime font-medium"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <PlatformTag platform={p === "youtube" ? "yt" : "tt"} />
                  {p === "youtube" ? "YouTube channel" : "TikTok account"}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label className="mb-2">Handle</Label>
            <input
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder={platform === "tiktok" ? "@yourtiktok" : "@yourchannel"}
              className={fieldCls}
            />
          </div>
          <div>
            <Label className="mb-2">{platform === "tiktok" ? "Profile link" : "Channel URL"}</Label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={platform === "tiktok" ? "tiktok.com/@yourtiktok" : "youtube.com/@yourchannel"}
              className={fieldCls}
            />
          </div>
          <div>
            <Label className="mb-2">Niche</Label>
            <input
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Gaming clips"
              className={fieldCls}
            />
          </div>
          <div>
            <Label className="mb-2">Weekly posting target</Label>
            <input
              type="number"
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              min={1}
              className={fieldCls}
            />
          </div>
          <div>
            <Label className="mb-2">Audience</Label>
            <input
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="Fans who watch every card and argue about details"
              className={fieldCls}
            />
          </div>
          <div>
            <Label className="mb-2">Clip style</Label>
            <input
              value={clipStyle}
              onChange={(e) => setClipStyle(e.target.value)}
              placeholder="30-60s cuts, on-screen text, slow-motion replays"
              className={fieldCls}
            />
          </div>
          <p className="text-muted-foreground text-[12px] sm:col-span-2">
            The more specific, the better the suggestions.
          </p>
          <div className="sm:col-span-2">
            <Label className="mb-2">Accent color</Label>
            <div className="flex gap-2">
              {COLOR_CHOICES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Accent ${c}`}
                  className={cn(
                    "transition-editorial h-6 w-6 rounded-lg",
                    color === c ? "outline outline-2 outline-offset-2 outline-[var(--lime)]" : "",
                  )}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          {error ? <p className="text-danger text-[12.5px] sm:col-span-2">{error}</p> : null}
        </div>
        <div className="hair-t flex items-center justify-between gap-3 px-5 py-4">
          <span className="text-muted-foreground text-[12px]">
            {platform === "tiktok"
              ? "After adding it, press Connect TikTok on the TikTok page to read its numbers."
              : "After adding it, press Refresh on the row to pull its YouTube numbers."}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="hair hover:bg-raised transition-editorial px-3.5 py-2 text-[13px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addChannel.isPending}
              className="bg-lime text-white rounded-lg transition-editorial px-3.5 py-2 text-[13px] font-medium whitespace-nowrap hover:opacity-85 disabled:opacity-50"
            >
              Add channel
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/**
 * Avatar image with a letter fallback. The bundled avatar lives on Lovable's
 * asset host, which other hosts can't serve, so a failed load must degrade.
 */
function ChannelAvatar({ channel }: { channel: Channel }) {
  const [failed, setFailed] = useState(false);
  if (channel.avatarUrl && !failed) {
    return (
      <img
        src={channel.avatarUrl}
        alt={`${channel.name} channel avatar`}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-8 w-8 shrink-0 rounded-lg object-cover"
      />
    );
  }
  return (
    <span
      className="num grid h-8 w-8 shrink-0 place-items-center text-[15px]"
      style={{ background: `${channel.color}1f`, color: channel.color }}
    >
      {channel.name[0]}
    </span>
  );
}

function RowStatus({ channel }: { channel: Channel }) {
  const connection = useConnectionFor(channel.id);
  const { connect, error, fallbackUrl, isPending } = useConnectFlow();
  const framed = useIsFramed();
  const sync = useSyncChannel();
  const refresh = useRefreshYouTube();
  const { data: status } = useIntegrationStatus();

  if (connection?.isConnected) {
    const mismatch = !looksLikeSameChannel(channel.handle, connection.googleChannelTitle);
    return (
      <span className="block">
        <span className="text-muted-foreground block truncate text-[12.5px]">
          Connected · {connection.googleChannelTitle}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground text-[11.5px]">
            {relativeTime(connection.lastSyncedAt)}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              sync.mutate({ channelId: channel.id });
            }}
            disabled={sync.isPending}
            className={textBtn}
          >
            {sync.isPending ? "Refreshing…" : "Refresh"}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void connect(channel.id);
            }}
            disabled={isPending}
            className={textBtn}
          >
            {isPending ? "Opening…" : "Reconnect"}
          </button>
        </span>
        {mismatch ? (
          <span className="text-muted-foreground mt-1 block text-[11.5px]">
            Connected as {connection.googleChannelTitle} — is that the right channel?
          </span>
        ) : null}
        {fallbackUrl ? (
          <span className="mt-1 block" onClick={(e) => e.stopPropagation()}>
            <ConnectFallback url={fallbackUrl} />
          </span>
        ) : null}
      </span>
    );
  }

  const failed = refresh.data && !refresh.data.ok;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground text-[11.5px]">{refreshedLabel(channel)}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          refresh.mutate(channel.id);
        }}
        disabled={refresh.isPending}
        className={textBtn}
      >
        {refresh.isPending ? "Refreshing…" : "Refresh"}
      </button>
      {failed ? (
        <span className="text-danger text-[11.5px]">Couldn&apos;t refresh — open the channel to see why</span>
      ) : null}
      {status?.youtubeOAuth ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void connect(channel.id);
          }}
          disabled={isPending}
          className={textBtn}
        >
          {isPending ? "Opening…" : "Connect"}
        </button>
      ) : null}
      {framed && status?.youtubeOAuth ? (
        <span className="text-muted-foreground text-[11.5px]">
          Opens in a new tab — Google sign-in can&apos;t run inside a preview frame.
        </span>
      ) : null}
      {fallbackUrl ? (
        <span onClick={(e) => e.stopPropagation()}>
          <ConnectFallback url={fallbackUrl} />
        </span>
      ) : null}
      {error ? <span className="text-danger text-[12px]">{error}</span> : null}
    </span>
  );
}

/** Status cell for a TikTok account: connected and refreshed, or how to connect it. */
function TikTokRowStatus({ channel, connected }: { channel: Channel; connected: boolean }) {
  const { data: status } = useIntegrationStatus();
  const account = channel.tiktok;
  if (connected) {
    return (
      <span className="text-muted-foreground block text-[12.5px]">
        Connected ·{" "}
        {account?.lastSyncedAt
          ? relativeTime(account.lastSyncedAt).replace(/^synced/, "refreshed")
          : "not refreshed yet"}
        {account?.syncError ? <span className="text-danger mt-1 block text-[11.5px]">{account.syncError}</span> : null}
      </span>
    );
  }
  return (
    <span className="text-muted-foreground block text-[12px]">
      {status?.tiktok ? "Not connected yet — " : "Typed in by hand · "}
      <Link
        to="/tiktok"
        onClick={(e) => e.stopPropagation()}
        className="text-lime hover:underline"
      >
        {status?.tiktok ? "connect on the TikTok page" : "TikTok page"}
      </Link>
    </span>
  );
}

export function ChannelsPage() {
  const { activeChannels, channels, loading } = useScope();
  const { data: workspace } = useWorkspace();
  const search = useSearch({ strict: false }) as ChannelsSearch;
  const [openId, setOpenId] = useState<string | null>(search.open ?? null);
  const [adding, setAdding] = useState(Boolean(search.add));

  // Links from quick search / the empty state open a panel or the add form.
  useEffect(() => {
    if (search.open) setOpenId(search.open);
  }, [search.open]);
  useEffect(() => {
    if (search.add) setAdding(true);
  }, [search.add]);
  const open = channels.find((c) => c.id === openId) ?? null;
  const { data: connections } = useYoutubeConnections();
  const refreshAll = useRefreshAllChannels();
  const { data: tiktokConnected } = useTikTokConnections();
  const singleSync = useSyncChannel();
  const autoSynced = useRef<Set<string>>(new Set());

  const connectedCount = (connections ?? []).filter((row) => row.isConnected).length;

  // Predicted score vs the clip's actual percentile, once enough have scored.
  const scopedIds = activeChannels.map((c) => c.id);
  const accuracy = predictionAccuracy(
    workspace.topics.filter((t) => scopedIds.includes(t.channelId)),
  );

  // A freshly connected channel has no stats yet — pull them once, automatically.
  useEffect(() => {
    for (const row of connections ?? []) {
      if (!row.isConnected || row.lastSyncedAt) continue;
      if (autoSynced.current.has(row.channelId)) continue;
      autoSynced.current.add(row.channelId);
      singleSync.mutate({ channelId: row.channelId });
    }
  }, [connections, singleSync]);

  // The OAuth callback must land top-level, never inside the preview frame.
  useEffect(() => {
    if (!search.yt) return;
    if (window.self === window.top) return;
    try {
      window.top?.location.replace(window.location.href);
    } catch {
      window.location.replace(window.location.href);
    }
  }, [search.yt]);



  return (
    <div>
      <PageHeader
        title="Channels"
        meta={`${channels.length} channels${connectedCount > 0 ? ` · ${connectedCount} signed in with Google` : ""}`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                refreshAll.mutate({
                  youtube: channels.filter((c) => c.platform === "youtube").map((c) => c.id),
                  tiktok: channels
                    .filter((c) => c.platform === "tiktok" && (tiktokConnected ?? []).includes(c.id))
                    .map((c) => c.id),
                })
              }
              disabled={refreshAll.isPending || channels.length === 0}
              className="hair hover:bg-surface transition-editorial px-4 py-2 text-[13px] disabled:opacity-50"
            >
              {refreshAll.isPending ? "Refreshing…" : "Refresh stats"}
            </button>
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="hair hover:bg-surface transition-editorial px-4 py-2 text-[13px]"
            >
              Add channel
            </button>
          </div>
        }
      />

      {accuracy.ready ? (
        <p className="text-muted-foreground mb-4 text-[12.5px]">
          Prediction accuracy — predictions off by {accuracy.meanAbsError} points on average across{" "}
          {accuracy.scored} scored topics.
        </p>
      ) : (
        <p className="text-muted-foreground mb-4 text-[12.5px]">
          Prediction accuracy — needs {ACCURACY_MIN_TOPICS}+ scored topics ({accuracy.scored} so far).
        </p>
      )}

      {refreshAll.data ? (
        <p className="text-muted-foreground mb-4 text-[12.5px]">
          Refreshed {refreshAll.data.refreshed} of {refreshAll.data.refreshed + refreshAll.data.failed} channels
          {refreshAll.data.failed > 0 ? " — open the others to see what went wrong." : "."}
        </p>
      ) : null}
      {search.yt === "connected" ? (
        <p className="text-muted-foreground mb-4 text-[12.5px]">
          Connected to {search.channel ?? "your YouTube channel"} — stats are being pulled in.
        </p>
      ) : null}
      {search.yt === "error" ? (
        <p className="text-danger mb-4 text-[12.5px]">
          {search.reason ?? "Could not complete the connection."}
        </p>
      ) : null}
      {search.tt === "connected" ? (
        <p className="text-muted-foreground mb-4 text-[12.5px]">
          TikTok connected — followers and recent videos are syncing.
        </p>
      ) : null}
      {search.tt === "error" ? (
        <p className="text-danger mb-4 text-[12.5px]">
          {search.reason ?? "Could not complete the TikTok connection."}
        </p>
      ) : null}

      {!loading && channels.length === 0 && !adding ? (
        <div className="mb-8">
          <EmptyWorkspace />
        </div>
      ) : null}

      <div className="hair overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-left">
          <thead>
            <tr className="hair-b bg-surface">
              {[
                "Channel",
                "Platform",
                "Niche",
                "Status",
                "Subscribers / followers",
                "Views 30d",
                "This week",
                "30 days",
              ].map((h) => (
                <th key={h} className="label-xs px-4 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {channels.map((c) => (
              <tr
                key={c.id}
                onClick={() => setOpenId(c.id)}
                className="hair-b transition-editorial cursor-pointer hover:bg-[var(--surface)]"
              >
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <ChannelDot color={c.color} />
                    <ChannelAvatar channel={c} />
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px]">{c.handle}</span>
                      <span className="text-muted-foreground block truncate text-[11.5px]">
                        {c.name}
                      </span>
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <span className="flex items-center gap-2 text-[12.5px]">
                    <PlatformTag platform={c.platform === "tiktok" ? "tt" : "yt"} />
                    {c.platform === "tiktok" ? "TikTok" : "YouTube"}
                  </span>
                </td>
                <td className="px-4 py-3.5">
                  <Chip>{c.niche}</Chip>
                </td>
                <td className="max-w-[200px] px-4 py-3.5">
                  {c.platform === "tiktok" ? (
                    <TikTokRowStatus channel={c} connected={(tiktokConnected ?? []).includes(c.id)} />
                  ) : (
                    <RowStatus channel={c} />
                  )}
                </td>
                <td className="px-4 py-3.5">
                  <span className="num text-[17px]">{compact(c.audienceCount)}</span>
                  <span className="text-muted-foreground ml-1.5 text-[11.5px]">
                    {c.platform === "tiktok" ? "followers" : "subscribers"}
                  </span>
                </td>
                <td className="num px-4 py-3.5 text-[17px]">
                  {c.platform === "tiktok" ? (
                    <span className="text-muted-foreground" title="Daily views are tracked for YouTube">
                      —
                    </span>
                  ) : (
                    compact(c.views30d)
                  )}
                </td>
                <td className="px-4 py-3.5">
                  <ProgressBar value={c.postedThisWeek} target={c.weeklyTarget} color={c.color} />
                </td>
                <td className="px-4 py-3.5">
                  <Sparkline
                    data={c.platform === "tiktok" ? (c.tiktok?.followersHistory ?? []) : c.history}
                    color={c.color}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open ? <DetailPanel channel={open} onClose={() => setOpenId(null)} /> : null}
      {adding ? (
        <AddChannelForm
          onClose={() => setAdding(false)}
          initialPlatform={search.add === "tiktok" ? "tiktok" : "youtube"}
        />
      ) : null}
    </div>
  );
}
