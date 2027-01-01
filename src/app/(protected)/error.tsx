"use client";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { RetryLater } from "@/components/ui/retry-later";
import { rateLimitWait } from "@/lib/rate-limit";

export default function ProtectedError({ error, retry }: { error: unknown; retry: () => void }) {
  const wait = rateLimitWait(error);
  if (wait !== null)
    return (
      <section aria-labelledby="err-title" className="flex max-w-xl flex-col items-start gap-4">
        <RetryLater seconds={wait} retry={retry} />
      </section>
    );
  return (
    <section aria-labelledby="err-title" className="flex max-w-xl flex-col items-start gap-4">
      <h1 id="err-title" className="m-0 text-title font-semibold">
        Something went wrong
      </h1>
      <Callout kind="error">
        The page could not be loaded. The service may be temporarily unavailable.
      </Callout>
      <Button variant="secondary" onClick={() => retry()}>
        Try again
      </Button>
    </section>
  );
}
