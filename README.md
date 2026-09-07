# Clipyard Studio

Build the frontend (UI only, mock data for now — no backend yet) for a multi-channel YouTube clip planning tool called **Clipyard**.

## Visual direction — this is critical
Dark studio / editorial. It must look like a hand-crafted professional creator tool, NOT a generic AI-generated shadcn template. Specifically:

- Background: near-black layered neutrals (#0B0B0C base, #121214 surfaces, #17171A raised). Not pure black, not slate-blue.
- Text: warm off-white (#EDEAE4) primary, muted #8A8780 secondary. Never pure white on pure black.
- ONE accent color only: an acidic lime-yellow (#D6FF3F) used sparingly — active states, key numbers, primary CTA. Plus a muted red (#E5484D) for "behind target" only.
- Typography does the heavy lifting: a tight, condensed grotesque for headings/numbers (use Inter Tight or Archivo from Google Fonts) at large sizes with negative letter-spacing; small uppercase 11px labels with wide tracking for metadata. Big numbers should be genuinely big (48-72px).
- Hairline 1px borders (rgba(255,255,255,0.07)) instead of drop shadows. Almost no border-radius — 4px max, sharp and editorial.
- NO emoji anywhere. NO gradient hero blobs. NO glassmorphism. NO centered marketing-style hero. NO "✨ AI-powered" badges. No decorative icons on every card.
- Dense information layout, generous whitespace between sections but tight within them. Think Linear / Vercel dashboard crossed with a print magazine grid.
- Subtle motion only: 150ms ease transitions on hover, no bouncy animations.

## Screens

**1. Sidebar (persistent, narrow, ~220px)**
- Wordmark "CLIPYARD" in condensed uppercase, small.
- Nav: Overview, Topics, Channels, Calendar, Settings.
- Below nav: a channel switcher listing the user's channels, each with a small colored dot and its handle. Clicking one filters the whole app to that channel. Also an "All channels" option at the top.

**2. Overview**
- A top row of 4 stat tiles: Total subscribers, Views (30d), Clips posted (7d), Topics in queue. Each shows a big condensed number, a tiny uppercase label above it, and a small delta line (+12.4% vs prev) in lime or red.
- A line chart of combined views over the last 30 days (use Recharts, dark-styled: no gridlines except faint horizontal, thin 1.5px lime line, no dots, tooltip is a small dark card).
- "Needs attention" list: channels behind their weekly posting target, shown as compact rows.
- "Fresh topics" — the 5 newest AI-suggested topics as compact rows with channel dot, title, and a score.

**3. Topics** (the core planner)
- A kanban board with 4 columns: Idea → Sourcing → Edited → Posted. Drag and drop cards between columns (use @dnd-kit).
- Each topic card: a colored channel dot + channel handle in tiny uppercase, the topic title in medium weight, a row of small meta chips (search term, estimated hook strength as a 0-100 score, target post date), and a subtle left border in the channel's color.
- Top bar of this screen: filter by channel, filter by score, a search input, and a prominent "Generate topics" button in lime (it opens a modal — see below; for now the modal just shows a form and produces mock results after a fake 1.2s loading state with a skeleton).
- Generate-topics modal: pick channel, niche/keywords input, tone select, number of topics slider, and a "Generate" button. Results appear as a checklist the user can select from and "Add 6 to board".

**4. Channels**
- A table/list of channels. Each row: colored dot, avatar placeholder (just a square with the channel initial, no images), handle, niche tag, subscribers, views 30d, clips posted this week vs target shown as a thin progress bar, and a tiny 30-day sparkline.
- Clicking a row opens a channel detail panel (slide-over from the right, not a new page): larger stats, a subs-over-time chart, a list of that channel's recent clips with views, and the channel's topic queue.
- An "Add channel" button that opens a form: handle, channel URL, niche, weekly posting target, accent color picker. Note in the form that YouTube auto-sync will connect later.

**5. Calendar**
- A month grid showing scheduled clip posts as small colored bars per channel. Compact, dense, no giant cells. A week-view toggle.

**6. Settings**
- Placeholder sections: Account, YouTube connection (a "Connect YouTube" button, disabled with "coming soon"), AI provider (a select: Claude / OpenAI, and a masked API key field — UI only, no storage yet), Defaults (default weekly target, default tone).

## Data
Seed realistic mock data in a single `src/data/mock.ts`: 4 channels with different niches (e.g. gaming clips, finance shorts, MMA breakdowns, tech news), ~18 topics spread across the 4 columns, 30 days of view history per channel, and ~12 recent clips. Make the mock data believable — no "Lorem ipsum", no "Channel 1 / Channel 2".

## Technical
- React + TypeScript + Tailwind. Use shadcn components where useful but restyle them so they don't look default — override the theme tokens rather than accepting the defaults.
- Fully responsive: on mobile the sidebar collapses to a bottom bar, the kanban becomes horizontally scrollable columns, stat tiles stack 2x2.
- Set the page title to "Clipyard" and remove any Lovable badge or "made with" tag if present.
- Everything typed, no `any`. Organize into `src/components/`, `src/pages/`, `src/data/`.

Build it well — this is a portfolio-quality UI, take the extra care on spacing, type scale, and restraint.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://ourclipyard.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/b5348f79-ec8c-4f84-bef8-5e84cc26469a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
