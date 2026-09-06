import { createFileRoute } from "@tanstack/react-router";

/**
 * Public landing page for the OAuth popup tab. The app itself sits behind the
 * preview auth gate, so the popup cannot land on /channels — it lands here,
 * confirms the result, and closes itself. The original tab picks the new
 * connection up through polling.
 */
function page(title: string, detail: string, tone: "ok" | "bad"): Response {
  const accent = tone === "ok" ? "#d6ff3f" : "#ff6b6b";
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; min-height:100vh; display:grid; place-items:center;
    background:#0b0b0c; color:#ededed;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  .card { text-align:center; padding:2rem; max-width:32rem; }
  .kicker { font-size:.7rem; letter-spacing:.22em; text-transform:uppercase; color:${accent}; }
  h1 { font-size:1.4rem; font-weight:600; margin:.75rem 0 .5rem; }
  p { color:#9a9a9d; font-size:.9rem; line-height:1.5; margin:0; }
</style></head>
<body><div class="card">
  <div class="kicker">Clipyard · YouTube</div>
  <h1>${title}</h1>
  <p>${detail}</p>
</div>
<script>setTimeout(function(){ try { window.close(); } catch (e) {} }, 2500);</script>
</body></html>`;
  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export const Route = createFileRoute("/api/public/youtube/done")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const reason = url.searchParams.get("reason");
        const channel = url.searchParams.get("channel");
        if (url.searchParams.get("yt") === "connected") {
          return page(
            "Channel connected",
            `${channel ?? "Your channel"} is linked. You can close this tab — Clipyard is already loading its numbers.`,
            "ok",
          );
        }
        return page(
          "Connection failed",
          `${reason ?? "Something went wrong"}. Close this tab and try again from Clipyard.`,
          "bad",
        );
      },
    },
  },
});
