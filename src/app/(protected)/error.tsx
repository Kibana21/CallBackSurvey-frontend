"use client";

export default function ProtectedError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section aria-labelledby="err-title">
      <h1 id="err-title">Something went wrong</h1>
      <p role="alert">The page could not be loaded. The service may be temporarily unavailable.</p>
      <button type="button" onClick={() => reset()}>
        Try again
      </button>
    </section>
  );
}
