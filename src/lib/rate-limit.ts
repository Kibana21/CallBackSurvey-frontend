// The BFF marks a refused page load with `RATE_LIMITED:<seconds>` in the error's digest, the one
// property that reaches the browser. Anything else is an ordinary failure.
export function rateLimitWait(error: unknown): number | null {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";
  const match = /^RATE_LIMITED:(\d{1,3})$/.exec(digest);
  if (!match) return null;
  return Math.min(60, Math.max(1, Number.parseInt(match[1]!, 10)));
}
