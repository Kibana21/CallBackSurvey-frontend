"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Shown when the service asked this person to slow down. It says what happened in plain words,
 * counts down the wait the service gave, and only then offers to load the page again. Nothing is
 * retried automatically, and nothing the person did was lost or half-applied.
 */
export function RetryLater({ seconds, retry }: { seconds: number; retry: () => void }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return (
    <>
      <h1 id="err-title" className="m-0 text-title font-semibold">
        Please wait a moment
      </h1>
      <p role="alert" className="m-0 text-body text-ink-secondary">
        You are working faster than the service allows, so this page was not loaded. Nothing was
        changed and nothing you saved was lost.
      </p>
      <p className="m-0 text-body text-ink-secondary" aria-live="polite">
        {left > 0
          ? `You can try again in ${left} second${left === 1 ? "" : "s"}.`
          : "You can try again now."}
      </p>
      <Button variant="secondary" disabled={left > 0} onClick={() => retry()}>
        Try again
      </Button>
    </>
  );
}
