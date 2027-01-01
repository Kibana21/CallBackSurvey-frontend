"use client";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";

export default function ProtectedError({ retry }: { error: unknown; retry: () => void }) {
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
