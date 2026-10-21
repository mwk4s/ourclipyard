import type { ReactNode } from "react";
import { Logo } from "@/components/ui-kit";
import { OPERATOR } from "@/lib/legal";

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
      <a href="/login" aria-label="Clipyard sign in">
        <Logo size={28} />
      </a>
      <h1 className="display mt-12 text-[48px] leading-tight">{title}</h1>
      <p className="text-muted-foreground mt-2 text-[12px]">
        Last updated {updated}
      </p>
      <div className="mt-8 flex flex-col gap-5 text-[14px] leading-relaxed [&_a]:text-lime [&_a]:underline-offset-2 [&_a:hover]:underline [&_h2]:display [&_h2]:mt-4 [&_h2]:text-[24px] [&_li]:ml-5 [&_li]:list-disc [&_p]:text-[var(--muted-foreground)] [&_strong]:text-foreground [&_strong]:font-medium [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:text-[var(--muted-foreground)]">
        {children}
      </div>
      <footer className="text-muted-foreground mt-16 flex flex-wrap gap-4 text-[11px]">
        <a href="/privacy" className="hover:text-foreground">
          Privacy
        </a>
        <a href="/terms" className="hover:text-foreground">
          Terms
        </a>
        <a href={`mailto:${OPERATOR.email}`} className="hover:text-foreground">
          {OPERATOR.email}
        </a>
        <span>ourclipyard.space</span>
      </footer>
    </div>
  );
}
