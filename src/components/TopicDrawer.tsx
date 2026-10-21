import { useState } from "react";
import { ChannelDot, Chip, Label, PlatformTag, Score, SectionTitle, Thumb } from "@/components/ui-kit";
import {
  useAddComment,
  useComments,
  useDeleteTopic,
  useMarkPosted,
  useUpdateTopic,
  useWorkspace,
} from "@/hooks/use-workspace";
import { COLUMNS, type Topic } from "@/lib/db";
import { compact, shortDate } from "@/lib/format";
import { isTikTokUrl, youtubeThumbnail, youtubeVideoId } from "@/lib/links";
import { cn } from "@/lib/utils";

const fieldCls =
  "hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--lime)]/50";
const textBtn =
  "text-muted-foreground hover:text-foreground transition-editorial text-[12px] tracking-[0.14em] uppercase disabled:opacity-50";

/** "Mark as posted" with an optional YouTube or TikTok link. */
export function MarkPostedForm({ topic, onDone }: { topic: Topic; onDone?: () => void }) {
  const markPosted = useMarkPosted();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await markPosted.mutateAsync({ topic, url });
      setUrl("");
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark it as posted.");
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="YouTube or TikTok link (optional)"
          className={fieldCls}
          inputMode="url"
        />
        <button
          type="submit"
          disabled={markPosted.isPending}
          className="bg-lime text-background transition-editorial shrink-0 px-3 py-2 text-[12.5px] font-medium hover:opacity-85 disabled:opacity-50"
        >
          {markPosted.isPending ? "Saving…" : "Mark posted"}
        </button>
      </div>
      <p className="text-muted-foreground text-[11.5px]">
        A TikTok link starts tracking that post right away; a YouTube link is matched to its clip
        on the next sync.
      </p>
      {error ? <p className="text-danger text-[12px]">{error}</p> : null}
    </form>
  );
}

function Comments({ topic }: { topic: Topic }) {
  const { data: comments, isLoading, error } = useComments(topic.id);
  const add = useAddComment();
  const [body, setBody] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    await add.mutateAsync({ topic, body });
    setBody("");
  }

  return (
    <div>
      <SectionTitle aside={comments ? `${comments.length}` : undefined}>Comments</SectionTitle>
      {error ? (
        <p className="text-muted-foreground text-[12px]">
          Comments need the latest database update (feature migration).
        </p>
      ) : isLoading ? (
        <p className="text-muted-foreground text-[12px]">Loading…</p>
      ) : (
        <ul className="mb-3">
          {(comments ?? []).map((c) => (
            <li key={c.id} className="hair-b py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="label-xs">{c.author}</span>
                <span className="text-muted-foreground text-[11px]">
                  {new Date(c.createdAt).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="mt-1 text-[13px] leading-snug whitespace-pre-wrap">{c.body}</p>
            </li>
          ))}
          {(comments ?? []).length === 0 ? (
            <li className="text-muted-foreground py-2 text-[12px]">No comments yet.</li>
          ) : null}
        </ul>
      )}
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-2">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Leave a note for the team"
          className={fieldCls}
        />
        <div className="flex justify-end">
          <button type="submit" disabled={add.isPending || !body.trim()} className={textBtn}>
            {add.isPending ? "Posting…" : "Add comment"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function TopicDrawer({ topic, onClose }: { topic: Topic; onClose: () => void }) {
  const { data: workspace } = useWorkspace();
  const update = useUpdateTopic();
  const remove = useDeleteTopic();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const channel = workspace.channels.find((c) => c.id === topic.channelId);
  const clip = workspace.clips.find((c) => c.topicId === topic.id);
  const tiktok = workspace.tiktokPosts.find((p) => p.topicId === topic.id);
  const postedVideoId = clip?.youtubeVideoId ?? youtubeVideoId(topic.postedUrl ?? "");

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose}>
      <aside
        className="bg-surface h-full w-full max-w-[520px] overflow-y-auto border-l border-[var(--border)]"
        onClick={(e) => e.stopPropagation()}
        aria-label="Topic details"
      >
        <div className="hair-b flex items-start justify-between gap-4 px-5 py-5">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2">
              <ChannelDot color={channel?.color ?? "#8A8780"} />
              <Label>{channel?.handle ?? "Channel"}</Label>
              <span className="label-xs opacity-60">· {topic.source}</span>
            </div>
            <h2 className="display text-xl leading-snug font-semibold">{topic.title}</h2>
          </div>
          <button type="button" onClick={onClose} className={cn(textBtn, "shrink-0")}>
            Close
          </button>
        </div>

        <div className="hair-b flex flex-wrap gap-1.5 px-5 py-3">
          {COLUMNS.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => update.mutate({ id: topic.id, patch: { status: col.id } })}
              className={cn(
                "transition-editorial rounded-[2px] px-2.5 py-1 text-[11.5px] tracking-[0.1em] uppercase",
                topic.column === col.id
                  ? "bg-lime text-background"
                  : "hair text-muted-foreground hover:text-foreground",
              )}
            >
              {col.label}
            </button>
          ))}
        </div>

        <div className="grid gap-5 px-5 py-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="mb-2">Assigned to</Label>
              <select
                value={topic.assignedTo ?? ""}
                onChange={(e) =>
                  update.mutate({ id: topic.id, patch: { assignedTo: e.target.value || null } })
                }
                className={fieldCls}
              >
                <option value="">Unassigned</option>
                {workspace.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label className="mb-2">Target date</Label>
              <input
                type="date"
                value={topic.targetDate}
                onChange={(e) =>
                  update.mutate({ id: topic.id, patch: { targetDate: e.target.value || null } })
                }
                className={fieldCls}
              />
            </div>
          </div>

          <dl className="grid gap-3 text-[13px]">
            {topic.hook ? (
              <div>
                <dt className="label-xs mb-1">Hook</dt>
                <dd className="leading-snug">“{topic.hook}”</dd>
              </div>
            ) : null}
            {topic.why ? (
              <div>
                <dt className="label-xs mb-1">Why it works</dt>
                <dd className="text-muted-foreground leading-snug">{topic.why}</dd>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-1.5">
              <Score value={topic.hookScore} />
              {topic.searchTerm ? <Chip>{topic.searchTerm}</Chip> : null}
              {topic.startTime && topic.endTime ? (
                <Chip>
                  {topic.startTime}–{topic.endTime}
                </Chip>
              ) : null}
            </div>
            {topic.sourceUrl ? (
              <a
                href={topic.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-lime truncate text-[12.5px] underline hover:opacity-80"
              >
                Source footage
              </a>
            ) : null}
          </dl>

          <div>
            <SectionTitle>{topic.column === "posted" ? "Posted" : "Post it"}</SectionTitle>
            {topic.column === "posted" ? (
              <div className="flex flex-col gap-3">
                <p className="text-muted-foreground text-[12.5px]">
                  {topic.postedAt ? `Posted ${shortDate(topic.postedAt.slice(0, 10))}` : "Posted"}
                  {topic.postedUrl ? (
                    <>
                      {" · "}
                      <a
                        href={topic.postedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-lime underline hover:opacity-80"
                      >
                        {isTikTokUrl(topic.postedUrl) ? "Open on TikTok" : "Open the video"}
                      </a>
                    </>
                  ) : null}
                </p>
                {clip ? (
                  <div className="flex items-center gap-3">
                    <Thumb src={postedVideoId ? youtubeThumbnail(postedVideoId) : null} shape="wide" alt="" />
                    <PlatformTag platform="yt" />
                    <span className="num text-[17px]">{compact(clip.lifetimeViews)}</span>
                    <span className="text-muted-foreground text-[12px]">views</span>
                  </div>
                ) : null}
                {tiktok ? (
                  <div className="flex items-center gap-3">
                    <Thumb src={tiktok.thumbnailUrl} shape="tall" alt="" />
                    <PlatformTag platform="tt" />
                    <span className="num text-[17px]">{compact(tiktok.views)}</span>
                    <span className="text-muted-foreground text-[12px]">views</span>
                  </div>
                ) : null}
                {!topic.postedUrl ? <MarkPostedForm topic={topic} /> : null}
              </div>
            ) : (
              <MarkPostedForm topic={topic} />
            )}
          </div>

          <Comments topic={topic} />

          <div className="hair-t flex items-center justify-between pt-4">
            {confirmDelete ? (
              <span className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    remove.mutate(topic.id);
                    onClose();
                  }}
                  className="text-danger transition-editorial text-[12px] tracking-[0.14em] uppercase"
                >
                  Delete for good
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className={textBtn}>
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className={textBtn}>
                Delete topic
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
