import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — Clipyard" },
      { name: "description", content: "How Clipyard handles YouTube and TikTok account data." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="October 21, 2026">
      <p>
        Clipyard (ourclipyard.space) is a private, invite-only planning tool used by a small team to
        plan short-form videos and track how they perform. There is no public sign-up.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>A username and password for each invited member. No email address is required.</li>
        <li>Channel details you enter yourself: handles, niches, posting targets, topic ideas, comments.</li>
        <li>
          With your permission via Google sign-in (read-only scopes youtube.readonly and
          yt-analytics.readonly): your channel’s title, subscriber count, daily views, watch time and
          per-video statistics.
        </li>
        <li>
          With your permission via TikTok Login Kit (scopes user.info.basic, user.info.stats,
          video.list): your display name, avatar, follower, like and video counts, and your public
          videos’ titles, cover images, posting times and view, like, comment and share counts.
        </li>
        <li>Public data about TikTok and YouTube videos whose links you paste in.</li>
      </ul>

      <h2>How we use it</h2>
      <p>
        Only to show these numbers back to the members of your own workspace: dashboards, rankings,
        schedules and optional alerts to your team’s Discord. We never post, comment, upload or
        change anything on your YouTube or TikTok account. We do not sell or share data with
        anyone, and we don’t use it for advertising.
      </p>

      <h2>Where it is stored</h2>
      <p>
        In a Supabase database (EU region) and processed on Vercel. Access tokens for YouTube and
        TikTok are stored server-side only and never sent to the browser. Topic ideas may be sent to
        Google Gemini to generate suggestions.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Disconnect YouTube or TikTok at any time from the Channels page; stored tokens are deleted.</li>
        <li>
          You can also revoke access in your Google account (Security → Third-party access) or in
          TikTok (Settings → Security → Apps and services).
        </li>
        <li>Ask the workspace owner to delete your account and all of its data at any time.</li>
      </ul>

      <h2>Contact</h2>
      <p>Questions or deletion requests go to the workspace owner who invited you.</p>
    </LegalPage>
  );
}
