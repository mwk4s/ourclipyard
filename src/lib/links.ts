/** Small URL helpers for YouTube and TikTok links, safe in browser and server. */

export function youtubeVideoId(url: string): string | null {
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/(?:shorts|live|embed)\/)([\w-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(trimmed);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function isTikTokUrl(url: string): boolean {
  return /^https?:\/\/(?:[\w-]+\.)?tiktok\.com\//i.test(url.trim());
}

/** The numeric id in a full TikTok video link; short vm.tiktok.com links have none. */
export function tiktokVideoId(url: string): string | null {
  return /\/video\/(\d{8,})/.exec(url)?.[1] ?? null;
}

export function youtubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}
