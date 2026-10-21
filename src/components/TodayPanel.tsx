import { useState } from "react";
import { ChannelDot, Chip, SectionTitle } from "@/components/ui-kit";
import { MarkPostedForm, TopicDrawer } from "@/components/TopicDrawer";
import { useWorkspace } from "@/hooks/use-workspace";
import { COLUMNS, isoDay, type Channel, type Topic } from "@/lib/db";
import { shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const columnLabel = new Map(COLUMNS.map((c) => [c.id, c.label]));

function TodayRow({
  topic,
  channel,
  assignee,
  overdue,
  onOpen,
}: {
  topic: Topic;
  channel: Channel | undefined;
  assignee: string | null;
  overdue: boolean;
  onOpen: () => void;
}) {
  const [posting, setPosting] = useState(false);
  return (
    <li className="hair-b py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <button type="button" onClick={onOpen} className="min-w-0 text-left">
          <span className="mb-1 flex items-center gap-2">
            <ChannelDot color={channel?.color ?? "#8B93A5"} size={6} />
            <span className="label-xs truncate">{channel?.handle}</span>
            {overdue ? (
              <span className="text-danger text-[11px]">due {shortDate(topic.targetDate)}</span>
            ) : null}
          </span>
          <span className="block truncate text-[13.5px]">{topic.title}</span>
        </button>
        <span className="flex shrink-0 items-center gap-2">
          <Chip>{columnLabel.get(topic.column) ?? topic.column}</Chip>
          {assignee ? <Chip>{assignee}</Chip> : null}
          <button
            type="button"
            onClick={() => setPosting((v) => !v)}
            className={cn(
              "transition-editorial px-2.5 py-1 text-[12px]",
              posting ? "hair text-muted-foreground" : "bg-lime text-white rounded-lg font-medium hover:opacity-85",
            )}
          >
            {posting ? "Cancel" : "Mark posted"}
          </button>
        </span>
      </div>
      {posting ? (
        <div className="mt-3">
          <MarkPostedForm topic={topic} onDone={() => setPosting(false)} />
        </div>
      ) : null}
    </li>
  );
}

/** What has to go out today, plus anything overdue, for the channels in scope. */
export function TodayPanel({ channels }: { channels: Channel[] }) {
  const { data: workspace } = useWorkspace();
  const [openId, setOpenId] = useState<string | null>(null);
  const today = isoDay(0);
  const ids = new Set(channels.map((c) => c.id));
  const pending = workspace.topics.filter((t) => ids.has(t.channelId) && t.column !== "posted");
  const due = pending.filter((t) => t.targetDate === today);
  const overdue = pending
    .filter((t) => t.targetDate < today)
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
    .slice(0, 5);
  const memberName = (id: string | null) =>
    id ? (workspace.members.find((m) => m.userId === id)?.name ?? null) : null;
  const open = workspace.topics.find((t) => t.id === openId) ?? null;

  return (
    <section>
      <SectionTitle aside={`${due.length} due · ${overdue.length} overdue`}>Today</SectionTitle>
      {due.length === 0 && overdue.length === 0 ? (
        <p className="text-muted-foreground text-[13px]">
          Nothing due today. Plan the week from the Calendar to fill the queue.
        </p>
      ) : (
        <ul>
          {[...due, ...overdue].map((topic) => (
            <TodayRow
              key={topic.id}
              topic={topic}
              channel={channels.find((c) => c.id === topic.channelId)}
              assignee={memberName(topic.assignedTo)}
              overdue={topic.targetDate < today}
              onOpen={() => setOpenId(topic.id)}
            />
          ))}
        </ul>
      )}
      {open ? <TopicDrawer topic={open} onClose={() => setOpenId(null)} /> : null}
    </section>
  );
}
