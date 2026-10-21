/** Optional string search params for routes that open dialogs from links. */

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export interface ChannelsSearch {
  yt?: string | undefined;
  tt?: string | undefined;
  channel?: string | undefined;
  reason?: string | undefined;
  add?: string | undefined;
  open?: string | undefined;
}

export function channelsSearch(search: Record<string, unknown>): ChannelsSearch {
  return {
    yt: str(search["yt"]),
    tt: str(search["tt"]),
    channel: str(search["channel"]),
    reason: str(search["reason"]),
    add: str(search["add"]),
    open: str(search["open"]),
  };
}

export interface TopicsSearch {
  generate?: string | undefined;
  topic?: string | undefined;
}

export function topicsSearch(search: Record<string, unknown>): TopicsSearch {
  return { generate: str(search["generate"]), topic: str(search["topic"]) };
}

export interface CalendarSearch {
  plan?: string | undefined;
}

export function calendarSearch(search: Record<string, unknown>): CalendarSearch {
  return { plan: str(search["plan"]) };
}

export interface IdeaSearch {
  hook?: string | undefined;
  channel?: string | undefined;
}

export function ideaSearch(search: Record<string, unknown>): IdeaSearch {
  return { hook: str(search["hook"]), channel: str(search["channel"]) };
}
