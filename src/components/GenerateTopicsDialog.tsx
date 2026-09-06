import { useState } from "react";
import { channels, generateMockTopics, type Topic } from "@/data/mock";
import { ChannelDot, Chip, Label, Score } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/format";

const TONES = ["Punchy", "Analytical", "Deadpan", "Hype", "Documentary"] as const;

export function GenerateTopicsDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onAdd: (topics: Topic[]) => void;
}) {
  const [channelId, setChannelId] = useState(channels[0]!.id);
  const [keywords, setKeywords] = useState("");
  const [tone, setTone] = useState<string>(TONES[0]);
  const [count, setCount] = useState(8);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Topic[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  if (!open) return null;

  function reset() {
    setResults(null);
    setSelected(new Set());
    setLoading(false);
  }

  function generate() {
    setLoading(true);
    setResults(null);
    window.setTimeout(() => {
      const gen = generateMockTopics(channelId, keywords, count);
      setResults(gen);
      setSelected(new Set(gen.slice(0, 6).map((t) => t.id)));
      setLoading(false);
    }, 1200);
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const channel = channels.find((c) => c.id === channelId)!;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:items-center">
      <div
        role="dialog"
        aria-label="Generate topics"
        className="hair bg-surface w-full max-w-[720px]"
      >
        <div className="hair-b flex items-center justify-between px-5 py-4">
          <div>
            <Label>AI topic generation</Label>
            <h2 className="display mt-1.5 text-xl font-semibold">Generate topics</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              reset();
            }}
            className="text-muted-foreground hover:text-foreground transition-editorial text-[12px] tracking-[0.14em] uppercase"
          >
            Close
          </button>
        </div>

        <div className="grid gap-5 p-5 sm:grid-cols-2">
          <div>
            <Label className="mb-2">Channel</Label>
            <select
              value={channelId}
              onChange={(e) => setChannelId(e.target.value)}
              className="hair bg-raised text-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px]"
            >
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.handle} — {c.niche}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label className="mb-2">Tone</Label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="hair bg-raised text-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px]"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <Label className="mb-2">Niche / keywords</Label>
            <input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder={`e.g. ${channel.niche.toLowerCase()}, weekly recaps`}
              className="hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--lime)]/50"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="mb-2 flex items-baseline justify-between">
              <Label>Number of topics</Label>
              <span className="num text-[15px]">{count}</span>
            </div>
            <input
              type="range"
              min={4}
              max={12}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="accent-lime w-full"
            />
          </div>
        </div>

        {loading ? (
          <div className="hair-t p-5">
            <Label className="mb-3">Generating</Label>
            <div className="flex flex-col gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="bg-raised h-[38px] w-full animate-pulse" />
              ))}
            </div>
          </div>
        ) : null}

        {results ? (
          <div className="hair-t p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <Label>{results.length} suggestions</Label>
              <span className="label-xs">{selected.size} selected</span>
            </div>
            <ul className="max-h-[280px] overflow-y-auto">
              {results.map((t) => {
                const on = selected.has(t.id);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => toggle(t.id)}
                      className={cn(
                        "hair-b transition-editorial flex w-full items-center gap-3 py-2.5 text-left",
                        on ? "bg-raised" : "hover:bg-raised/60",
                      )}
                    >
                      <span
                        className={cn(
                          "hair grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[2px]",
                          on && "bg-lime border-[var(--lime)]",
                        )}
                      >
                        {on ? <span className="bg-background h-[7px] w-[7px]" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px]">{t.title}</span>
                        <span className="mt-1 flex items-center gap-1.5">
                          <ChannelDot color={channel.color} size={6} />
                          <Chip>{t.searchTerm}</Chip>
                          <Chip>{shortDate(t.targetDate)}</Chip>
                        </span>
                      </span>
                      <Score value={t.hookScore} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="hair-t flex items-center justify-between gap-3 px-5 py-4">
          <span className="text-muted-foreground text-[12px]">
            Suggestions are mocked until the AI provider is connected.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={generate}
              disabled={loading}
              className="hair text-foreground transition-editorial hover:bg-raised px-3.5 py-2 text-[13px] disabled:opacity-50"
            >
              {results ? "Regenerate" : "Generate"}
            </button>
            {results ? (
              <button
                type="button"
                onClick={() => {
                  onAdd(results.filter((t) => selected.has(t.id)));
                  onOpenChange(false);
                  reset();
                }}
                disabled={selected.size === 0}
                className="bg-lime text-background transition-editorial px-3.5 py-2 text-[13px] font-medium hover:opacity-85 disabled:opacity-40"
              >
                Add {selected.size} to board
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
