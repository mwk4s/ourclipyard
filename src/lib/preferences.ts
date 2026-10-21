/** Per-browser defaults from Settings. Stored locally; nothing here is shared. */

export const TONES = ["Punchy", "Analytical", "Deadpan", "Hype", "Documentary"] as const;
export type Tone = (typeof TONES)[number];

const TARGET_KEY = "clipyard.defaults.weeklyTarget";
const TONE_KEY = "clipyard.defaults.tone";

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); the default simply isn't kept.
  }
}

export function readDefaultWeeklyTarget(): number {
  const value = Number(read(TARGET_KEY));
  return Number.isInteger(value) && value >= 1 && value <= 50 ? value : 8;
}

export function writeDefaultWeeklyTarget(value: number): void {
  write(TARGET_KEY, String(Math.min(50, Math.max(1, Math.round(value)))));
}

export function readDefaultTone(): Tone {
  const value = read(TONE_KEY);
  return (TONES as readonly string[]).includes(value ?? "") ? (value as Tone) : TONES[0];
}

export function writeDefaultTone(value: Tone): void {
  write(TONE_KEY, value);
}
