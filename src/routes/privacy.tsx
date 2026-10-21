import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL_UPDATED, OPERATOR } from "@/lib/legal";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — Clipyard" },
      {
        name: "description",
        content: "Who runs Clipyard, what data it processes from YouTube and TikTok, and your rights.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const mail = <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>;
  return (
    <LegalPage title="Privacy policy" updated={LEGAL_UPDATED}>
      <p>
        Clipyard (ourclipyard.space) is a private, invite-only tool a small team uses to plan
        short-form videos and see how they perform on YouTube and TikTok. It is free, there is no
        public sign-up, and it shows no ads.
      </p>

      <h2>Who is responsible</h2>
      <p>
        {OPERATOR.name ? (
          <>
            <strong>{OPERATOR.name}</strong>, reachable at {mail}, is responsible for this site
            (the “controller” under the EU General Data Protection Regulation, GDPR, and the Swiss
            Federal Act on Data Protection, FADP).
          </>
        ) : (
          <>
            The operator of ourclipyard.space, reachable at {mail}, is responsible for this site
            (the “controller” under the EU General Data Protection Regulation, GDPR, and the Swiss
            Federal Act on Data Protection, FADP).
          </>
        )}{" "}
        Write to that address for any question about your data, or to use any of the rights below.
      </p>

      <h2>When you visit the site</h2>
      <ul>
        <li>
          Our host, Vercel, processes your IP address, browser type and the time of the request to
          deliver the pages and protect them from abuse, and keeps short-lived server logs. Legal
          basis: our legitimate interest in running a secure website (Art. 6(1)(f) GDPR).
        </li>
        <li>
          There are no analytics, no tracking or advertising cookies, and no social media plugins.
          Fonts and images of the site itself are served from ourclipyard.space, not from third
          parties.
        </li>
        <li>
          Signed-in members’ browsers store the sign-in session and a few display settings (for
          example the channel last picked on a dashboard) in local storage. This is strictly
          necessary for the service you asked for, so no consent is needed for it.
        </li>
      </ul>

      <h2>Member accounts and workspace content</h2>
      <ul>
        <li>
          For each invited member: a username, a password (stored only as a secure hash) and sign-in
          times. No email address or real name is needed.
        </li>
        <li>
          What members enter: channel handles and links, niches, posting targets, topic ideas,
          schedules and comments.
        </li>
        <li>
          Legal basis: providing the service members signed up for (Art. 6(1)(b) GDPR).
        </li>
      </ul>

      <h2>YouTube data</h2>
      <ul>
        <li>
          Clipyard reads public information about the channels added to it: the latest videos with
          their titles, publish times, views and likes from YouTube’s public video feed, and the
          subscriber and video counts shown on the channel’s public page.
        </li>
        <li>
          If a YouTube API key is set up, it also reads public channel and video statistics through
          the YouTube API Services. Optionally, a member can sign a channel in with Google
          (read-only scopes youtube.readonly and yt-analytics.readonly) to add that channel’s own
          analytics, such as watch time and retention.
        </li>
        <li>
          Clipyard uses YouTube API Services. By connecting YouTube you agree to the{" "}
          <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
            YouTube Terms of Service
          </a>
          , and Google’s handling of the data is described in the{" "}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
            Google Privacy Policy
          </a>
          . You can revoke a Google sign-in any time at{" "}
          <a
            href="https://myaccount.google.com/connections"
            target="_blank"
            rel="noopener noreferrer"
          >
            myaccount.google.com/connections
          </a>
          .
        </li>
      </ul>

      <h2>TikTok data</h2>
      <ul>
        <li>
          Only after you log in with TikTok and allow it (TikTok Login Kit, scopes user.info.basic,
          user.info.stats and video.list), Clipyard reads your display name, avatar, follower, like
          and video counts, and your public videos’ titles, cover images, posting times and view,
          like, comment and share counts. Legal basis: your consent (Art. 6(1)(a) GDPR).
        </li>
        <li>
          For TikTok links pasted in by a member, Clipyard reads the public title, author and cover
          image through TikTok’s public embed service.
        </li>
        <li>
          This data is only shown to the members of your own workspace. Clipyard never posts,
          comments, uploads or changes anything on TikTok, and does not sell or share TikTok data.
        </li>
        <li>
          You can disconnect any time on the TikTok page of Clipyard (the stored access tokens are
          deleted at once), or remove Clipyard from the apps connected to your account in TikTok’s
          settings. To have the TikTok data already stored deleted too, delete the channel in
          Clipyard or write to {mail}.
        </li>
      </ul>

      <h2>AI suggestions and alerts</h2>
      <ul>
        <li>
          When a member asks for topic ideas, the channel’s description (niche, audience, style),
          recent video titles and numbers, and existing ideas are sent to Google’s Gemini API, which
          may run a web search to write the suggestions. Depending on Google’s terms for the plan in
          use, Google may use this content to improve its services, so please don’t put personal
          information into ideas or comments.
        </li>
        <li>
          If the workspace turns on alerts, short summaries of channel numbers are posted to the
          team’s own Discord channel.
        </li>
      </ul>

      <h2>Who receives data</h2>
      <ul>
        <li>Supabase (database and sign-in), data stored in the EU (Ireland).</li>
        <li>Vercel Inc. (hosting and server functions), USA.</li>
        <li>Google (YouTube and the Gemini API) and TikTok, as described above.</li>
        <li>Discord, only if alerts are turned on.</li>
        <li>
          Inside the signed-in app, video thumbnails and avatars load directly from YouTube’s and
          TikTok’s servers, which then see the member’s IP address.
        </li>
      </ul>
      <p>
        Some of these companies process data in the USA or other countries outside the EU and
        Switzerland. Transfers rely on the EU–US Data Privacy Framework (and its Swiss extension)
        where the company is certified, or on the EU Commission’s standard contractual clauses.
        Nobody else receives your data, and it is never used for advertising.
      </p>

      <h2>How long it is kept</h2>
      <ul>
        <li>Account data: until the account is deleted.</li>
        <li>
          Channel data (topics, videos, statistics, TikTok tracking): until the channel is deleted
          with “Delete channel”, which removes all of it at once.
        </li>
        <li>YouTube and TikTok access tokens: until you disconnect or the channel is deleted.</li>
        <li>Server logs: only as long as the host keeps them for operation and security.</li>
      </ul>

      <h2>Your rights</h2>
      <p>
        You can ask for access to your data, correction, deletion, restriction of processing, a copy
        in a portable format, and you can object to processing based on legitimate interest. Where
        processing is based on consent (such as TikTok), you can withdraw it at any time, which
        doesn’t affect what was done before. Write to {mail}. You also have the right to complain
        to a data protection authority — in the EU, the one where you live or work; in Switzerland,
        the Federal Data Protection and Information Commissioner (FDPIC).
      </p>

      <h2>Children</h2>
      <p>Clipyard is not meant for anyone under 16.</p>

      <h2>Changes</h2>
      <p>
        When the way Clipyard handles data changes, this page is updated and the date at the top
        shows the latest version.
      </p>
    </LegalPage>
  );
}
