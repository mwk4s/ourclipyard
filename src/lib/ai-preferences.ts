export type AiModel = "gemini-2.5-flash" | "gemini-2.5-pro";

const KEY = "clipyard.ai.model";
const DEFAULT_MODEL: AiModel = "gemini-2.5-flash";

export function readModelPreference(): AiModel {
  if (typeof window === "undefined") return DEFAULT_MODEL;
  const stored = window.localStorage.getItem(KEY);
  return stored === "gemini-2.5-pro" || stored === "gemini-2.5-flash" ? stored : DEFAULT_MODEL;
}

export function writeModelPreference(model: AiModel): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, model);
}
