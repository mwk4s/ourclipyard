import { useState } from "react";
import {
  AnimatedNumber,
  EmptyWorkspace,
  PageHeader,
  SectionTitle,
  StatTile,
  Thumb,
  buttonPrimary,
  percentChange,
} from "@/components/ui-kit";
import {
  ChannelPicker,
  NoChannelsYet,
  SetupSteps,
  TrendChart,
  usePickedChannel,
} from "@/components/DashboardParts";
import { TikTokBlock } from "@/components/TikTokBlock";
import { useWorkspace } from "@/hooks/use-workspace";
import { relativeTime } from "@/hooks/use-youtube";
import {
  useIntegrationStatus,
  useStartTikTokConnect,
  useSyncTikTok,
  useTikTokConnections,
} from "@/hooks/use-integrations";
import { compact, full } from "@/lib/format";

/** Must match the redirect the server sends to TikTok (OAUTH_REDIRECT_ORIGIN, the live domain). */
const CALLBACK_URL = "https://ourclipyard.space/api/public/tiktok/callback";

export function TikTokDashboard() {
  const { data, isLoading } = useWorkspace();
  const channels = data.channels.filter((c) => c.platform === "tiktok");
  const [channelId, pickChannel] = usePickedChannel("tiktok", channels);
  const channel = channels.find((c) => c.id === channelId);
  const { data: status } = useIntegrationStatus();
  const { data: connected } = useTikTokConnections();
  const sync = useSyncTikTok();
  const startConnect = useStartTikTokConnect();
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [connectUrl, setConnectUrl] = useState<string | null>(null);
  const setChannelId = (id: string) => {
    setNotice(null);
    setConnectUrl(null);
    pickChannel(id);
  };

  if (!isLoading && channels.length === 0) {
    return (
      <div>
        <PageHeader title="TikTok" meta="Followers and post numbers for one account at a time." />
        {data.channels.length === 0 ? <EmptyWorkspace /> : <NoChannelsYet platform="tiktok" />}
      </div>
    );
  }

  const account = channel?.tiktok ?? null;
  const isApi = (connected ?? []).includes(channelId);
  const posts = data.tiktokPosts
    .filter((p) => p.channelId === channelId)
    .sort((a, b) => b.views - a.views);
  const postViews = posts.reduce((sum, p) => sum + p.views, 0);
  const followersStart = account?.followersHistory.find((v) => v > 0) ?? 0;

  async function refresh() {
    setNotice(null);
    const result = await sync.mutateAsync(channelId);
    setNotice(
      result.ok
        ? { error: false, text: `Updated${result.videos === undefined ? "" : ` — ${result.videos} videos read`}.` }
        : { error: true, text: result.error },
    );
  }

  async function connect() {
    setNotice(null);
    const result = await startConnect.mutateAsync(channelId);
    if (!result.ok) return setNotice({ error: true, text: result.error });
    const opened = window.open(result.url, "_blank", "noopener,noreferrer");
    if (!opened) setConnectUrl(result.url);
  }

  return (
    <div>
      <PageHeader
        title="TikTok"
        meta={
          channel
            ? `${channel.handle} · ${
                isApi
                  ? account?.lastSyncedAt
                    ? relativeTime(account.lastSyncedAt).replace(/^synced/, "refreshed")
                    : "not refreshed yet"
                  : status?.tiktok
                    ? "press Connect TikTok to read its numbers"
                    : "numbers typed in by hand"
              }`
            : "Followers and post numbers for one account at a time."
        }
        actions={
          <>
            <ChannelPicker channels={channels} value={channelId} onChange={setChannelId} />
            {isApi ? (
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={!channelId || sync.isPending}
                className={buttonPrimary}
              >
                {sync.isPending ? "Refreshing…" : "Refresh"}
              </button>
            ) : status?.tiktok ? (
              <button
                type="button"
                onClick={() => void connect()}
                disabled={!channelId || startConnect.isPending}
                className={buttonPrimary}
              >
                {startConnect.isPending ? "Opening…" : "Connect TikTok"}
              </button>
            ) : null}
          </>
        }
      />

      {notice ? (
        <p className={`${notice.error ? "text-danger" : "text-muted-foreground"} -mt-6 mb-8 text-[13.5px]`}>
          {notice.text}
        </p>
      ) : null}
      {account?.syncError && isApi ? (
        <p className="text-danger -mt-6 mb-8 text-[13.5px]">{account.syncError}</p>
      ) : null}
      {connectUrl ? (
        <p className="-mt-6 mb-8 text-[13.5px]">
          <a href={connectUrl} target="_blank" rel="noopener" className="text-lime underline">
            Open TikTok sign-in
          </a>
        </p>
      ) : null}

      {status && !status.tiktok && !isApi ? (
        <div className="mb-10">
          <SetupSteps
            title="Turn on one-click Refresh"
            intro="TikTok only shares account numbers with apps you sign in to. A personal developer app in Sandbox mode is free, needs no review, and works for your own accounts — about 15 minutes, once."
            steps={[
              {
                text: "Sign in at TikTok for Developers and create an app (Manage apps → Connect an app).",
                href: "https://developers.tiktok.com/apps",
                linkText: "Open",
              },
              {
                text: "Add the Login Kit product and tick the scopes user.info.basic, user.info.stats and video.list.",
              },
              { text: "Under Login Kit → Redirect URI, add", code: CALLBACK_URL },
              { text: "Switch the app to Sandbox and add your TikTok account(s) under Target users." },
              {
                text: "Copy the Client key and Client secret into Vercel → Settings → Environment Variables as",
                code: "TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET",
              },
              { text: "Redeploy, come back here and press Connect TikTok — then Refresh any time." },
            ]}
          />
        </div>
      ) : null}

      {channel && account ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label="Followers"
              value={<AnimatedNumber value={account.followers} />}
              raw={account.followers >= 1000 ? full(account.followers) : undefined}
              deltaValue={percentChange(account.followers, followersStart)}
              deltaLabel="last 30 days"
            />
            <StatTile
              label="Likes"
              value={<AnimatedNumber value={account.likes} />}
              deltaValue={null}
              note={isApi ? "All time" : "Updates with auto-refresh"}
            />
            <StatTile
              label="Videos"
              value={<AnimatedNumber value={account.videoCount} format={String} />}
              deltaValue={null}
              note={isApi ? "On the account" : "Updates with auto-refresh"}
            />
            <StatTile
              label="Views on tracked posts"
              value={<AnimatedNumber value={postViews} />}
              deltaValue={null}
              note={`${posts.length} posts tracked`}
            />
          </div>

          <div className="mt-10 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <section className="card p-5 sm:p-6">
              <SectionTitle aside="Last 30 days">Followers</SectionTitle>
              <TrendChart values={account.followersHistory} unit="followers" zeroBased={false} />
            </section>
            <section className="card p-5 sm:p-6">
              <SectionTitle aside="By views">Top posts</SectionTitle>
              {posts.length === 0 ? (
                <p className="text-muted-foreground text-[13.5px]">
                  {isApi ? "Press Refresh to read your latest videos." : "No posts tracked yet."}
                </p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {posts.slice(0, 5).map((p) => (
                    <li key={p.id} className="flex items-center gap-3">
                      <Thumb src={p.thumbnailUrl} shape="tall" alt="" />
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-lime transition-editorial min-w-0 flex-1 truncate text-[13.5px]"
                      >
                        {p.title || "Untitled post"}
                      </a>
                      <span className="num shrink-0 text-[14px]">{compact(p.views)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </>
      ) : null}

      {channel ? (
        <section className="card mt-10 overflow-hidden">
          <TikTokBlock key={channel.id} channel={channel} />
        </section>
      ) : null}
    </div>
  );
}
