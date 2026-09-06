import { useState } from "react";
import { Label, PageHeader, SectionTitle } from "@/components/ui-kit";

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
  const [provider, setProvider] = useState("claude");
  const [key, setKey] = useState("");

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
        <SectionTitle aside="Not connected">YouTube connection</SectionTitle>
        <Row
          title="Auto-sync stats"
          hint="Pull subscribers, views and posted clips directly from your channels."
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled
              className="hair text-muted-foreground cursor-not-allowed px-3.5 py-2 text-[13px] opacity-60"
            >
              Connect YouTube
            </button>
            <Label>Coming soon</Label>
          </div>
        </Row>
      </section>

      <section className="mb-12">
        <SectionTitle>AI provider</SectionTitle>
        <Row title="Model provider" hint="Used for topic generation and hook scoring.">
          <select value={provider} onChange={(e) => setProvider(e.target.value)} className={inputCls}>
            <option value="claude">Claude</option>
            <option value="openai">OpenAI</option>
          </select>
        </Row>
        <Row title="API key" hint="Nothing is stored yet — this field is interface only.">
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="sk-••••••••••••••••••••"
            className={inputCls}
          />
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
