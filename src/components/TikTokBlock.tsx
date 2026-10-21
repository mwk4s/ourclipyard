import { useState } from "react";
import { Label, PlatformTag, SectionTitle, Thumb } from "@/components/ui-kit";
import {
  useAddTikTokPost,
  useDeleteTikTokPost,
  useLinkTikTokToClip,
  useRemoveTikTokAccount,
  useSaveTikTokAccount,
  useUpdateTikTokNumbers,
  useWorkspace,
} from "@/hooks/use-workspace";
import {
  useDisconnectTikTok,
  useIntegrationStatus,
  useStartTikTokConnect,
  useSyncTikTok,
  useTikTokConnections,
} from "@/hooks/use-integrations";
import { relativeTime } from "@/hooks/use-youtube";
import type { Channel, TikTokPost } from "@/lib/db";
import { compact, shortDate } from "@/lib/format";

const fieldCls =
  "hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-lg px-2.5 py-2 text-[13px] outline-none focus:border-[var(--lime)]/50";
const textBtn =
  "text-muted-foreground hover:text-foreground transition-editorial text-[12px] disabled:opacity-50";
const primaryBtn =
  "bg-lime text-white rounded-lg transition-editorial shrink-0 px-3 py-2 text-[12.5px] font-medium hover:opacity-85 disabled:opacity-50";

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Try again.";
}

function NumbersForm({ post, onDone }: { post: TikTokPost; onDone: () => void }) {
  const update = useUpdateTikTokNumbers();
  const [values, setValues] = useState({
    views: String(post.views),
    likes: String(post.likes),
    comments: String(post.comments),
    shares: String(post.shares),
  });
  const fields = ["views", "likes", "comments", "shares"] as const;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await update.mutateAsync({
      post,
      numbers: {
        views: Number(values.views) || 0,
        likes: Number(values.likes) || 0,
        comments: Number(values.comments) || 0,
        shares: Number(values.shares) || 0,
      },
    });
    onDone();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
      {fields.map((field) => (
        <label key={field} className="flex flex-col gap-1">
          <span className="label-xs">{field}</span>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            value={values[field]}
            onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
            className={fieldCls}
          />
        </label>
      ))}
      <div className="col-span-2 flex items-end gap-2 sm:col-span-1">
        <button type="submit" disabled={update.isPending} className={primaryBtn}>
          {update.isPending ? "Saving" : "Save"}
        </button>
      </div>
    </form>
  );
}

function PostRow({ post, channel }: { post: TikTokPost; channel: Channel }) {
  const { data } = useWorkspace();
  const link = useLinkTikTokToClip();
  const remove = useDeleteTikTokPost();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  // YouTube videos live on the workspace's YouTube channels, not on the TikTok account itself.
  const youtubeIds = new Set(
    data.channels.filter((c) => c.platform === "youtube" || c.id === channel.id).map((c) => c.id),
  );
  const clips = data.clips.filter((c) => youtubeIds.has(c.channelId));

  return (
    <li className="hair-b py-3">
      <div className="flex items-start gap-3">
        <Thumb src={post.thumbnailUrl} shape="tall" alt="" />
        <div className="min-w-0 flex-1">
          <a
            href={post.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-lime transition-editorial block truncate text-[13px]"
          >
            {post.title || "Untitled post"}
          </a>
          <div className="text-muted-foreground mt-1 flex flex-wrap gap-x-3 text-[11.5px] tabular-nums">
            {post.postedAt ? <span>{shortDate(post.postedAt.slice(0, 10))}</span> : null}
            <span>{compact(post.views)} views</span>
            <span>{compact(post.likes)} likes</span>
            <span>{compact(post.comments)} comments</span>
            <span>{compact(post.shares)} shares</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <select
              value={post.clipId ?? ""}
              onChange={(e) => link.mutate({ postId: post.id, clipId: e.target.value || null })}
              className="hair bg-raised text-foreground max-w-[220px] rounded-lg px-2 py-1 text-[11.5px]"
              aria-label="Same clip on YouTube"
            >
              <option value="">Same clip on YouTube: none</option>
              {clips.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title.slice(0, 60)}
                </option>
              ))}
            </select>
            {post.source === "manual" ? (
              <button type="button" onClick={() => setEditing((v) => !v)} className={textBtn}>
                {editing ? "Cancel" : "Update numbers"}
              </button>
            ) : (
              <span className="text-muted-foreground text-[11.5px]">Synced automatically</span>
            )}
            {confirm ? (
              <>
                <button
                  type="button"
                  onClick={() => remove.mutate(post.id)}
                  className="text-danger transition-editorial text-[12px]"
                >
                  Remove
                </button>
                <button type="button" onClick={() => setConfirm(false)} className={textBtn}>
                  Keep
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirm(true)} className={textBtn}>
                Remove
              </button>
            )}
          </div>
          {editing ? <NumbersForm post={post} onDone={() => setEditing(false)} /> : null}
        </div>
      </div>
    </li>
  );
}

/** TikTok account + posts for one channel, inside the channel detail panel. */
export function TikTokBlock({ channel }: { channel: Channel }) {
  const { data } = useWorkspace();
  const { data: status } = useIntegrationStatus();
  const { data: connected } = useTikTokConnections();
  const saveAccount = useSaveTikTokAccount();
  const removeAccount = useRemoveTikTokAccount();
  const addPost = useAddTikTokPost();
  const startConnect = useStartTikTokConnect();
  const sync = useSyncTikTok();
  const disconnect = useDisconnectTikTok();

  const account = channel.tiktok;
  const isApi = (connected ?? []).includes(channel.id);
  const posts = data.tiktokPosts.filter((p) => p.channelId === channel.id);

  const [handle, setHandle] = useState(account?.handle ?? "");
  const [followers, setFollowers] = useState(String(account?.followers ?? ""));
  const [postUrl, setPostUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [connectUrl, setConnectUrl] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!handle.trim()) return setError("Enter the TikTok @handle.");
    try {
      await saveAccount.mutateAsync({
        channelId: channel.id,
        handle,
        followers: Number(followers) || 0,
      });
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!postUrl.trim()) return;
    try {
      await addPost.mutateAsync({ channelId: channel.id, url: postUrl });
      setPostUrl("");
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function connect() {
    setError(null);
    const result = await startConnect.mutateAsync(channel.id);
    if (!result.ok) return setError(result.error);
    const opened = window.open(result.url, "_blank", "noopener,noreferrer");
    if (!opened) setConnectUrl(result.url);
  }

  return (
    <div className="hair-b px-5 py-5">
      <SectionTitle aside={account ? (isApi ? "Auto-sync" : "Manual") : undefined}>
        <span className="inline-flex items-center gap-2">
          <PlatformTag platform="tt" /> TikTok
        </span>
      </SectionTitle>

      <form onSubmit={(e) => void save(e)} className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
        <label className="flex flex-col gap-1">
          <Label>Account</Label>
          <input
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="@yourtiktok"
            className={fieldCls}
            disabled={isApi}
          />
        </label>
        <label className="flex flex-col gap-1">
          <Label>Followers</Label>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            value={followers}
            onChange={(e) => setFollowers(e.target.value)}
            className={fieldCls}
            disabled={isApi}
          />
        </label>
        <div className="flex items-end">
          {!isApi ? (
            <button type="submit" disabled={saveAccount.isPending} className={primaryBtn}>
              {account ? "Update" : "Track TikTok"}
            </button>
          ) : null}
        </div>
      </form>

      {account ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {isApi ? (
            <>
              <span className="text-muted-foreground text-[12.5px]">
                {compact(account.followers)} followers · {relativeTime(account.lastSyncedAt)}
              </span>
              <button
                type="button"
                onClick={() => sync.mutate(channel.id)}
                disabled={sync.isPending}
                className={textBtn}
              >
                {sync.isPending ? "Syncing…" : "Sync now"}
              </button>
              <button type="button" onClick={() => disconnect.mutate(channel.id)} className={textBtn}>
                Disconnect
              </button>
            </>
          ) : status?.tiktok ? (
            <button
              type="button"
              onClick={() => void connect()}
              disabled={startConnect.isPending}
              className={textBtn}
            >
              {startConnect.isPending ? "Opening…" : "Connect for auto-sync"}
            </button>
          ) : (
            <span className="text-muted-foreground text-[12px]">
              Auto-sync turns on once your TikTok developer app is set up (steps on the TikTok page).
            </span>
          )}
          {!isApi ? (
            <button type="button" onClick={() => removeAccount.mutate(account.id)} className={textBtn}>
              Stop tracking
            </button>
          ) : null}
          {account.syncError ? <span className="text-danger text-[12px]">{account.syncError}</span> : null}
          {connectUrl ? (
            <a href={connectUrl} target="_blank" rel="noopener" className="text-lime text-[12.5px] underline">
              Open TikTok sign-in
            </a>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={(e) => void add(e)} className="mt-5 flex gap-2">
        <input
          value={postUrl}
          onChange={(e) => setPostUrl(e.target.value)}
          placeholder="Paste a TikTok video link to track it"
          inputMode="url"
          className={fieldCls}
        />
        <button type="submit" disabled={addPost.isPending || !postUrl.trim()} className={primaryBtn}>
          {addPost.isPending ? "Adding…" : "Add post"}
        </button>
      </form>
      {error ? <p className="text-danger mt-2 text-[12.5px]">{error}</p> : null}

      {posts.length > 0 ? (
        <ul className="mt-4">
          {posts.map((post) => (
            <PostRow key={post.id} post={post} channel={channel} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground mt-3 text-[12px]">
          No TikTok posts tracked yet. Title, thumbnail and posting time fill in automatically.
        </p>
      )}
    </div>
  );
}
