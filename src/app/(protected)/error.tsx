"use client";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";

export default function ProtectedError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section aria-labelledby="err-title" className="flex max-w-xl flex-col items-start gap-4">
      <h1 id="err-title" className="m-0 text-[22px] font-semibold">
        Something went wrong
      </h1>
      <Callout kind="error">
        The page could not be loaded. The service may be temporarily unavailable.
      </Callout>
      <Button variant="secondary" onClick={() => reset()}>
        Try again
      </Button>
    </section>
  );
}
