/**
 * Server-only Gemini helpers shared by clip finding, insight analysis and
 * title adaptation. Never import this from browser code — the API key is read
 * from the server environment.
 */

export const DEFAULT_GEMINI_MODEL = "gemini-3.6-flash";

export interface GeminiPart {
  text?: string;
  file_data?: { file_uri: string; mime_type?: string };
}

export interface GeminiPayload {
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string }[] };
  }[];
  promptFeedback?: { blockReason?: string };
}

interface GeminiErrorBody {
  error?: { message?: string; status?: string };
}

/** Turns a Gemini failure into a short, user-safe sentence. */
export function mapGeminiFailure(status: number, body: string): string {
  let parsed: GeminiErrorBody = {};
  try {
    parsed = JSON.parse(body) as GeminiErrorBody;
  } catch {
    parsed = {};
  }
  const detail = `${parsed.error?.status ?? ""} ${parsed.error?.message ?? ""}`.toUpperCase();

  if (
    detail.includes("VIDEO") &&
    (detail.includes("PER DAY") ||
      detail.includes("DURATION") ||
      detail.includes("QUOTA") ||
      detail.includes("LIMIT"))
  ) {
    return "Daily video analysis limit reached";
  }
  if (status === 400 && detail.includes("API_KEY_INVALID")) {
    return "Gemini API key is invalid — check the GEMINI_API_KEY secret";
  }
  if (status === 400 && detail.includes("VIDEO")) {
    return "Gemini could not read that video — make sure it is public and try again";
  }
  if (status === 403) return "Gemini API is not enabled for this key's project";
  if (status === 429) return "Gemini free-tier rate limit hit — wait a minute and try again";
  if (status === 503) return "Gemini is overloaded, retry shortly";
  return "The request to Gemini failed. Try again in a moment.";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** One POST to Gemini, retried once after 2s on 429/503. */
export async function geminiFetch(model: string, apiKey: string, body: string): Promise<Response> {
  const call = (): Promise<Response> =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body,
    });
  let response = await call();
  if (response.status === 429 || response.status === 503) {
    await sleep(2000);
    response = await call();
  }
  return response;
}

export function payloadText(payload: GeminiPayload): string {
  return payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
}

export type JsonResult<T> = { ok: true; value: T } | { ok: false; error: string };

export interface JsonRequest {
  model?: string;
  systemPrompt?: string;
  parts: GeminiPart[];
  responseSchema: unknown;
  temperature?: number;
}

/** Runs one structured-JSON Gemini call and parses the result. */
export async function geminiJson<T>(request: JsonRequest): Promise<JsonResult<T>> {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) return { ok: false, error: "Gemini key is not configured yet." };

  const body = JSON.stringify({
    ...(request.systemPrompt
      ? { system_instruction: { parts: [{ text: request.systemPrompt }] } }
      : {}),
    contents: [{ role: "user", parts: request.parts }],
    generationConfig: {
      temperature: request.temperature ?? 0.6,
      responseMimeType: "application/json",
      responseSchema: request.responseSchema,
    },
  });

  let response: Response;
  try {
    response = await geminiFetch(request.model ?? DEFAULT_GEMINI_MODEL, apiKey, body);
  } catch {
    return { ok: false, error: "Could not reach Gemini. Check the connection and retry." };
  }

  if (!response.ok) {
    const text = await response.text();
    console.error(`[gemini] request failed [${response.status}] ${text.slice(0, 400)}`);
    return { ok: false, error: mapGeminiFailure(response.status, text) };
  }

  const payload = (await response.json()) as GeminiPayload;
  const candidate = payload.candidates?.[0];
  if (!candidate) {
    return {
      ok: false,
      error: payload.promptFeedback?.blockReason
        ? "Gemini blocked this request for safety."
        : "Gemini returned nothing. Retry.",
    };
  }
  if (candidate.finishReason === "SAFETY" || candidate.finishReason === "PROHIBITED_CONTENT") {
    return { ok: false, error: "Gemini blocked this request for safety." };
  }
  if (candidate.finishReason === "MAX_TOKENS") {
    return { ok: false, error: "The response was cut short. Ask for less and retry." };
  }

  const content = payloadText(payload);
  if (!content.trim()) return { ok: false, error: "Gemini returned an empty response. Retry." };

  try {
    return { ok: true, value: JSON.parse(content) as T };
  } catch {
    return { ok: false, error: "Gemini returned an unreadable response. Retry." };
  }
}
