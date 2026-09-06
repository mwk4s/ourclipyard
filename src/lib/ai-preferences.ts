export type AiModel = "gemini-3.6-flash" | "gemini-3.1-pro-preview";

const KEY = "clipyard.ai.model";
const DEFAULT_MODEL: AiModel = "gemini-3.6-flash";

export function readModelPreference(): AiModel {
  if (typeof window === "undefined") return DEFAULT_MODEL;
  const stored = window.localStorage.getItem(KEY);
  return stored === "gemini-3.1-pro-preview" || stored === "gemini-3.6-flash" ? stored : DEFAULT_MODEL;
}

export function writeModelPreference(model: AiModel): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, model);
}
