import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL_UPDATED, OPERATOR } from "@/lib/legal";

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
  const mail = <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>;
  return (
    <LegalPage title="Terms of service" updated={LEGAL_UPDATED}>
      <p>
        Clipyard (ourclipyard.space) is a private, invite-only workspace for planning short-form
        videos and seeing how they perform on YouTube and TikTok. It is run by{" "}
        {OPERATOR.name ? <strong>{OPERATOR.name}</strong> : "its operator"} ({mail}) and is free of
        charge. By signing in you agree to these terms.
      </p>

      <h2>Accounts</h2>
      <ul>
        <li>Accounts are created by the operator; there is no public sign-up.</li>
        <li>Keep your password to yourself. You are responsible for what is done with your account.</li>
        <li>The operator can remove access at any time, and you can ask for your account to be deleted at any time.</li>
      </ul>

      <h2>Connecting YouTube and TikTok</h2>
      <ul>
        <li>Only add or connect channels and accounts that you own or are allowed to manage.</li>
        <li>
          Clipyard only reads information and statistics. It never posts, comments, uploads or
          changes anything on YouTube or TikTok.
        </li>
        <li>
          You remain bound by the{" "}
          <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
            YouTube Terms of Service
          </a>{" "}
          and the{" "}
          <a
            href="https://www.tiktok.com/legal/page/global/terms-of-service/en"
            target="_blank"
            rel="noopener noreferrer"
          >
            TikTok Terms of Service
          </a>
          .
        </li>
      </ul>

      <h2>Fair use</h2>
      <p>
        Don’t try to access other people’s data, break or overload the service, or use it for
        anything unlawful.
      </p>

      <h2>Your content</h2>
      <p>
        Ideas, comments and plans you add stay yours; you allow Clipyard to store and process them
        only to run the service for your workspace. AI suggestions are a starting point — check them
        before you publish anything. You are responsible for what you publish.
      </p>

      <h2>Numbers and availability</h2>
      <p>
        Statistics come from YouTube and TikTok and can be delayed, rounded (public counts above
        1,000) or estimated (marked with ≈). Because Clipyard is free, there is no guarantee that it
        is always available, and features can change or end.
      </p>

      <h2>Liability</h2>
      <p>
        Liability for intent and gross negligence, and for injury to life, body or health, is
        unlimited. Otherwise, since Clipyard is provided free of charge, liability for slight
        negligence is excluded as far as the law allows.
      </p>

      <h2>Privacy</h2>
      <p>
        How data is handled is explained in the <a href="/privacy">privacy policy</a>.
      </p>

      <h2>Changes</h2>
      <p>
        These terms may be updated; the date at the top shows the latest version. Questions go to{" "}
        {mail}.
      </p>
    </LegalPage>
  );
}
