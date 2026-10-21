import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useScope } from "@/components/channel-scope";
import {
  Chip,
  ChannelDot,
  EmptyWorkspace,
  Label,
  PageHeader,
  PlatformTag,
  Score,
  SectionTitle,
  Thumb,
} from "@/components/ui-kit";
import { COLUMNS, type Channel, type ColumnId, type Topic } from "@/lib/db";
import { useMoveTopic, useWorkspace } from "@/hooks/use-workspace";
import { shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { GenerateTopicsDialog } from "@/components/GenerateTopicsDialog";
import { FindClipsDialog } from "@/components/FindClipsDialog";
import { TopicDrawer } from "@/components/TopicDrawer";
import { isTikTokUrl, youtubeThumbnail, youtubeVideoId } from "@/lib/links";
import type { TopicsSearch } from "@/lib/search-params";

/** Thumbnail + platform of a posted topic, when its video is known. */
function usePostedMedia(topic: Topic): { platform: "yt" | "tt"; src: string | null } | null {
  const { data } = useWorkspace();
  if (topic.column !== "posted") return null;
  const tiktok = data.tiktokPosts.find((p) => p.topicId === topic.id);
  if (tiktok || (topic.postedUrl && isTikTokUrl(topic.postedUrl))) {
    return { platform: "tt", src: tiktok?.thumbnailUrl ?? null };
  }
  const clip = data.clips.find((c) => c.topicId === topic.id);
  const videoId = clip?.youtubeVideoId ?? youtubeVideoId(topic.postedUrl ?? "");
  return videoId ? { platform: "yt", src: youtubeThumbnail(videoId) } : null;
}

function TopicCard({
  topic,
  channel,
  dragging,
}: {
  topic: Topic;
  channel: Channel | undefined;
  dragging?: boolean;
}) {
  const { data } = useWorkspace();
  const color = channel?.color ?? "#8A8780";
  const media = usePostedMedia(topic);
  const assignee = topic.assignedTo
    ? data.members.find((m) => m.userId === topic.assignedTo)?.name
    : undefined;
  return (
    <article
      className={cn(
        "bg-raised transition-editorial border-y border-r border-[var(--border)] p-3 pl-3",
        dragging ? "opacity-90" : "hover:bg-[oklch(0.25_0.003_285)]",
      )}
      style={{ borderLeft: `2px solid ${color}` }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <ChannelDot color={color} size={6} />
          <span className="label-xs truncate">{(channel?.handle ?? "").replace("@", "")}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {media ? <PlatformTag platform={media.platform} /> : null}
          {assignee ? (
            <span
              title={`Assigned to ${assignee}`}
              className="bg-surface text-foreground grid h-4 min-w-4 place-items-center rounded-[2px] px-1 text-[10px] font-medium uppercase"
            >
              {assignee.slice(0, 1)}
            </span>
          ) : null}
          <span className="label-xs opacity-60">{topic.source}</span>
        </span>
      </div>
      <div className="flex items-start gap-2.5">
        {media?.src ? (
          <Thumb src={media.src} shape={media.platform === "yt" ? "wide" : "tall"} alt="" />
        ) : null}
        <h3 className="min-w-0 text-[13.5px] leading-snug font-medium">{topic.title}</h3>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {topic.startTime && topic.endTime ? (
          <span className="hair num text-foreground rounded-[2px] px-1.5 py-0.5 text-[11px] leading-4">
            {topic.startTime}–{topic.endTime}
          </span>
        ) : null}
        {topic.searchTerm ? <Chip>{topic.searchTerm}</Chip> : null}
        <Chip>{shortDate(topic.targetDate)}</Chip>
        <Score value={topic.hookScore} />
      </div>
    </article>
  );
}

function DraggableCard({
  topic,
  channel,
  onOpen,
}: {
  topic: Topic;
  channel: Channel | undefined;
  onOpen: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: topic.id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      // A drag needs 4px of movement, so a plain click still opens the card.
      onClick={() => onOpen(topic.id)}
      className={cn("cursor-grab touch-none outline-none", isDragging && "opacity-30")}
    >
      <TopicCard topic={topic} channel={channel} />
    </div>
  );
}

function Column({
  id,
  label,
  items,
  channelFor,
  onOpen,
}: {
  id: ColumnId;
  label: string;
  items: Topic[];
  channelFor: (id: string) => Channel | undefined;
  onOpen: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div className="flex w-[280px] shrink-0 flex-col lg:w-auto">
      <div className="hair-b mb-3 flex items-baseline justify-between pb-2">
        <Label>{label}</Label>
        <span className="num text-[13px]">{items.length}</span>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          "transition-editorial flex min-h-[220px] flex-col gap-2 p-1",
          isOver && "bg-surface outline outline-1 outline-[var(--lime)]/40",
        )}
      >
        {items.map((t) => (
          <DraggableCard key={t.id} topic={t} channel={channelFor(t.channelId)} onOpen={onOpen} />
        ))}
        {items.length === 0 ? (
          <p className="text-muted-foreground px-2 py-6 text-[12px]">Drop topics here</p>
        ) : null}
      </div>
    </div>
  );
}

export function TopicsPage() {
  const { scope, setScope, channels, channelById, loading } = useScope();
  const { data, isLoading } = useWorkspace();
  const move = useMoveTopic();
  const search = useSearch({ strict: false }) as TopicsSearch;
  const navigate = useNavigate();
  const [minScore, setMinScore] = useState(0);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  // Links like /topics?generate=1 (empty state, quick search) open the generator.
  useEffect(() => {
    if (search.generate) setOpen(true);
  }, [search.generate]);

  const drawerTopic = data.topics.find((t) => t.id === search.topic) ?? null;
  const openTopic = (id: string) =>
    void navigate({ to: "/topics", search: { topic: id }, replace: true });
  const closeTopic = () => void navigate({ to: "/topics", search: {}, replace: true });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const filtered = useMemo(
    () =>
      data.topics.filter(
        (t) =>
          (scope === "all" || t.channelId === scope) &&
          t.hookScore >= minScore &&
          (query.trim() === "" ||
            (t.title + t.searchTerm).toLowerCase().includes(query.trim().toLowerCase())),
      ),
    [data.topics, scope, minScore, query],
  );

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const col = e.over?.id as ColumnId | undefined;
    if (!col) return;
    const topic = data.topics.find((t) => t.id === e.active.id);
    if (!topic || topic.column === col) return;
    move.mutate({ id: topic.id, status: col });
  }

  const active = data.topics.find((t) => t.id === activeId);

  if (!loading && channels.length === 0) {
    return (
      <div>
        <PageHeader title="Topics" meta="No channels yet" />
        <EmptyWorkspace />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Topics"
        meta={isLoading ? "Loading pipeline" : `${filtered.length} topics in pipeline`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFinderOpen(true)}
              className="hair text-foreground transition-editorial hover:bg-raised px-3.5 py-2 text-[13px]"
            >
              Find clips
            </button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="bg-lime text-background transition-editorial px-4 py-2 text-[13px] font-medium tracking-tight hover:opacity-85"
            >
              Generate topics
            </button>
          </div>
        }
      />

      <div className="hair bg-surface mb-8 flex flex-wrap items-center gap-3 p-3">
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value)}
          className="hair bg-raised text-foreground rounded-[2px] px-2.5 py-1.5 text-[12.5px]"
          aria-label="Filter by channel"
        >
          <option value="all">All channels</option>
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              {c.handle}
            </option>
          ))}
        </select>

        <select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="hair bg-raised text-foreground rounded-[2px] px-2.5 py-1.5 text-[12.5px]"
          aria-label="Filter by score"
        >
          <option value={0}>Any score</option>
          <option value={60}>60+</option>
          <option value={75}>75+</option>
          <option value={85}>85+ only</option>
        </select>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search topics"
          className="hair bg-raised text-foreground placeholder:text-muted-foreground min-w-[160px] flex-1 rounded-[2px] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[var(--lime)]/50"
        />
      </div>

      {mounted ? (
        <DndContext
          sensors={sensors}
          onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
          onDragEnd={onDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="-mx-4 overflow-x-auto px-4 pb-4 lg:mx-0 lg:overflow-visible lg:px-0">
            <div className="flex gap-4 lg:grid lg:grid-cols-4 lg:gap-6">
              {COLUMNS.map((col) => (
                <Column
                  key={col.id}
                  id={col.id}
                  label={col.label}
                  items={filtered.filter((t) => t.column === col.id)}
                  channelFor={channelById}
                  onOpen={openTopic}
                />
              ))}
            </div>
          </div>
          <DragOverlay dropAnimation={null}>
            {active ? (
              <div className="w-[280px]">
                <TopicCard topic={active} channel={channelById(active.channelId)} dragging />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 pb-4 lg:mx-0 lg:overflow-visible lg:px-0">
          <div className="flex gap-4 lg:grid lg:grid-cols-4 lg:gap-6">
            {COLUMNS.map((col) => (
              <div key={col.id} className="flex w-[280px] shrink-0 flex-col lg:w-auto">
                <div className="hair-b mb-3 flex items-baseline justify-between pb-2">
                  <Label>{col.label}</Label>
                  <span className="num text-[13px]">
                    {filtered.filter((t) => t.column === col.id).length}
                  </span>
                </div>
                <div className="flex flex-col gap-2 p-1">
                  {filtered
                    .filter((t) => t.column === col.id)
                    .map((t) => (
                      <TopicCard key={t.id} topic={t} channel={channelById(t.channelId)} />
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <section className="mt-14">
        <SectionTitle aside="Drag cards between columns · click to open">Pipeline notes</SectionTitle>
        <p className="text-muted-foreground max-w-[62ch] text-[13px] leading-relaxed">
          Scores are an estimated hook strength from 0 to 100 based on search velocity and title
          pattern. Anything above 85 is worth pulling forward in the schedule. The hooks that
          actually performed are collected in the{" "}
          <Link to="/insights" className="text-lime underline hover:opacity-80">
            hook library
          </Link>
          .
        </p>
      </section>

      <GenerateTopicsDialog open={open} onOpenChange={setOpen} />
      <FindClipsDialog open={finderOpen} onOpenChange={setFinderOpen} />
      {drawerTopic ? <TopicDrawer topic={drawerTopic} onClose={closeTopic} /> : null}
    </div>
  );
}
