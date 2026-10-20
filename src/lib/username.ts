export const USERNAME_DOMAIN = "ourclipyard.space";

/** Normalizes a typed username: lowercase, trimmed, email-safe characters only. */
export function normalizeUsername(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
}

/** Deterministic internal address used for the credential lookup. */
export function usernameToEmail(value: string): string {
  return `${normalizeUsername(value)}@${USERNAME_DOMAIN}`;
}

/** Turns the stored internal address back into the display username. */
export function emailToUsername(email: string | undefined): string {
  if (!email) return "";
  const [local, domain] = email.split("@");
  if (domain === USERNAME_DOMAIN && local) return local;
  return email;
}
