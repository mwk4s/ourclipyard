export type AiModel = "gpt-4o-mini" | "gpt-4o";

const KEY = "clipyard.ai.model";
const DEFAULT_MODEL: AiModel = "gpt-4o-mini";

export function readModelPreference(): AiModel {
  if (typeof window === "undefined") return DEFAULT_MODEL;
  const stored = window.localStorage.getItem(KEY);
  return stored === "gpt-4o" || stored === "gpt-4o-mini" ? stored : DEFAULT_MODEL;
}

export function writeModelPreference(model: AiModel): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, model);
}
