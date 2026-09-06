# Switch topic generation to your Gemini key

Important first: the key you pasted is now visible in this chat. Treat it as exposed — revoke it in Google AI Studio and create a fresh one. Also, it doesn't look like a standard Gemini API key (those start with `AIza`), so please double-check you're copying the API key, not an OAuth token.

## What changes

1. **Store the key securely.** I'll open a secure input for `GEMINI_API_KEY`; you paste the new key there so it never appears in chat or in the code.
2. **Topic generation calls Google instead of OpenAI.** The idea generator switches to Gemini, keeping the exact same behaviour: your channel details, keywords, tone and count go in; a checklist of ideas with hook, search term, score and suggested date comes back. No visual change anywhere.
3. **Settings.** The provider line reads Google Gemini, with a model choice (Gemini 2.5 Flash / Gemini 2.5 Pro) and the same read-only note that the key is stored on the server. Still no key field in the browser.
4. **Clear errors.** Invalid key, no quota/billing, and rate-limited each show their own short message in the generate window with a Retry button, as today.

## Technical notes

- New secret `GEMINI_API_KEY`, read only inside the server function handler.
- `src/lib/topics.functions.ts`: swap the OpenAI chat-completions call for `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, using `responseMimeType: "application/json"` plus a `responseSchema` mirroring the current strict schema (`topics[]` of `{title, search_term, hook, why, score, suggested_date}`), `temperature: 0.9`. Same auth check (JWT + channel ownership), same context loading (last 25 titles, top 5 clips), same system prompt text.
- `mapOpenAiFailure` becomes `mapGeminiFailure`: 400/403 invalid key, 429 quota vs rate limit, generic otherwise. Key never logged or returned.
- `src/lib/ai-preferences.ts`: model union becomes `gemini-2.5-flash | gemini-2.5-pro`, default flash; existing stored value falls back to the default.
- No `any`; no changes to styling, layout, or any other page.
