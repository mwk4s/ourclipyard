import { useEffect, useState } from "react";
import { PageHeader, SectionTitle } from "@/components/ui-kit";
import { useSeedDemoData, useWorkspace } from "@/hooks/use-workspace";
import {
  relativeTime,
  useDisconnectYoutube,
  useYoutubeConnections,
} from "@/hooks/use-youtube";
import { readModelPreference, writeModelPreference, type AiModel } from "@/lib/ai-preferences";

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="hair-b grid gap-3 py-4 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-8">
      <div>
        <div className="text-[13.5px]">{title}</div>
        {hint ? <p className="text-muted-foreground mt-1 text-[12px]">{hint}</p> : null}
      </div>
      <div className="max-w-[380px]">{children}</div>
    </div>
  );
}

const inputCls =
  "hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--lime)]/50";

export function SettingsPage() {
  const [model, setModel] = useState<AiModel>("gemini-3.6-flash");
  const seed = useSeedDemoData();
  const { data: connections } = useYoutubeConnections();
  const { data: workspace } = useWorkspace();
  const disconnect = useDisconnectYoutube();
  const channels = workspace.channels;
  const connected = (connections ?? []).filter((c) => c.isConnected);

  useEffect(() => setModel(readModelPreference()), []);

  return (
    <div className="max-w-[880px]">
      <PageHeader title="Settings" meta="Workspace configuration" />

      <section className="mb-12">
        <SectionTitle>Account</SectionTitle>
        <Row title="Display name">
          <input defaultValue="Evangelos Mokas" className={inputCls} />
        </Row>
        <Row title="Email">
          <input defaultValue="ev@clipyard.studio" className={inputCls} />
        </Row>
        <Row title="Timezone">
          <select defaultValue="Europe/Athens" className={inputCls}>
            <option>Europe/Athens</option>
            <option>Europe/London</option>
            <option>America/New_York</option>
            <option>Asia/Tokyo</option>
          </select>
        </Row>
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
                title={channel?.handle ?? c.googleChannelTitle}
                hint={`${c.googleChannelTitle} · ${relativeTime(c.lastSyncedAt)}`}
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
        <SectionTitle>AI provider</SectionTitle>
        <Row title="Provider" hint="Used for topic generation and hook scoring.">
          <div className="hair bg-raised rounded-[2px] px-2.5 py-2 text-[13px]">Google Gemini</div>
        </Row>
        <Row title="Model">
          <select
            value={model}
            onChange={(e) => {
              const next = e.target.value as AiModel;
              setModel(next);
              writeModelPreference(next);
            }}
            className={inputCls}
          >
            <option value="gemini-3.6-flash">gemini-3.6-flash</option>
            <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview</option>
          </select>
        </Row>
        <Row title="API key">
          <p className="text-muted-foreground text-[12.5px] leading-relaxed">
            The key is stored server-side as a secret and never reaches the browser.
          </p>
        </Row>
      </section>

      <section className="mb-12">
        <SectionTitle>Demo data</SectionTitle>
        <Row
          title="Load demo data"
          hint="Adds a sample channel with 30 days of stats, topics and posted clips to your account."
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
            {seed.isSuccess ? <span className="text-muted-foreground text-[12px] tracking-[0.14em] uppercase">Loaded</span> : null}
            {seed.isError ? <span className="text-danger text-[12.5px]">Could not load demo data.</span> : null}
          </div>
        </Row>
      </section>

      <section className="mb-12">
        <SectionTitle>Defaults</SectionTitle>
        <Row title="Default weekly target" hint="Applied to newly added channels.">
          <input type="number" defaultValue={8} min={1} className={inputCls} />
        </Row>
        <Row title="Default tone">
          <select defaultValue="Punchy" className={inputCls}>
            <option>Punchy</option>
            <option>Analytical</option>
            <option>Deadpan</option>
            <option>Hype</option>
            <option>Documentary</option>
          </select>
        </Row>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          className="bg-lime text-background transition-editorial px-4 py-2 text-[13px] font-medium hover:opacity-85"
        >
          Save changes
        </button>
      </div>
    </div>
  );
}
