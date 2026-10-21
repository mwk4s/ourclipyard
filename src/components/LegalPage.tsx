import type { ReactNode } from "react";

/** Plain public page for the privacy policy and terms (no sign-in needed). */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-[720px] px-5 py-10 sm:py-16">
      <a href="/login" className="display text-[15px] font-semibold tracking-[0.22em]">
        CLIPYARD
      </a>
      <h1 className="display mt-10 text-4xl font-semibold">{title}</h1>
      <p className="text-muted-foreground mt-2 text-[12px] tracking-[0.1em] uppercase">
        Last updated {updated}
      </p>
      <div className="mt-8 flex flex-col gap-5 text-[14px] leading-relaxed [&_h2]:display [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-[var(--muted-foreground)] [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:text-[var(--muted-foreground)]">
        {children}
      </div>
      <footer className="text-muted-foreground mt-16 flex gap-4 text-[11px] tracking-[0.1em] uppercase">
        <a href="/privacy" className="hover:text-foreground">
          Privacy
        </a>
        <a href="/terms" className="hover:text-foreground">
          Terms
        </a>
        <span>ourclipyard.space</span>
      </footer>
    </div>
  );
}
