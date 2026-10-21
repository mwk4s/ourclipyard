// Clipyard service worker: lets the site install as a phone app and shows a
// small offline page instead of the browser's error. Nothing is cached, so
// signed-in data is always fresh.
const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Offline — Clipyard</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0B0B0C;color:#EDEAE4;
font:14px/1.5 system-ui,sans-serif}main{text-align:center;padding:24px}h1{font-size:15px;letter-spacing:.22em}
p{color:#8A8780}button{margin-top:16px;background:#D6FF3F;color:#0B0B0C;border:0;padding:10px 16px;font-weight:600}</style>
</head><body><main><h1>CLIPYARD</h1><p>You're offline. Clipyard needs a connection to load your workspace.</p>
<button onclick="location.reload()">Try again</button></main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } }),
    ),
  );
});
