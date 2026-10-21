import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of service — Clipyard" },
      { name: "description", content: "Terms for using the Clipyard workspace." },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="October 21, 2026">
      <p>
        Clipyard (ourclipyard.space) is a private workspace for planning and measuring short-form
        videos. By signing in you agree to these terms.
      </p>

      <h2>Access</h2>
      <ul>
        <li>Accounts are created by the workspace owner. Keep your password to yourself.</li>
        <li>The owner can remove access at any time.</li>
      </ul>

      <h2>Connected accounts</h2>
      <p>
        You may connect YouTube and TikTok accounts you are allowed to manage. Clipyard only reads
        statistics; it never posts or changes anything on those platforms. You remain bound by
        YouTube’s and TikTok’s own terms.
      </p>

      <h2>Your content</h2>
      <p>
        Ideas, comments and plans you add belong to your workspace. AI suggestions are a starting
        point — check them before you publish anything.
      </p>

      <h2>No warranty</h2>
      <p>
        Clipyard is provided as-is, without guarantees of availability or accuracy. Numbers come
        from YouTube and TikTok and can be delayed or estimated (marked with ≈).
      </p>

      <h2>Changes</h2>
      <p>These terms may be updated; the date above shows the latest version.</p>
    </LegalPage>
  );
}
