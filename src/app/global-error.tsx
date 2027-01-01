"use client";

import { buttonVariants } from "@/components/ui/button";
import "./globals.css";

// Root-level fallback (replaces the root layout when it fails, e.g. the protected layout cannot
// reach the backend). Rendered on the client by Next.js's per-request, nonce-carrying error
// shell, so the strict CSP stays intact. It shows no error details. The plain link below works
// even if no script runs; "Try again" needs JavaScript. See design-system.md §2 (CSP) for the
// separate built-in 500 document limitation.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong · CallBackSurvey</title>
        <main id="main" className="flex min-h-screen items-center justify-center bg-canvas p-6">
          <div className="flex w-full max-w-md flex-col items-start gap-4 rounded-panel border border-line bg-surface p-8">
            <h1 className="m-0 text-title font-semibold">Something went wrong</h1>
            <p role="alert" className="m-0 text-body text-ink-secondary">
              An unexpected error occurred. The service may be temporarily unavailable.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => retry()}
                className={buttonVariants({ variant: "secondary" })}
              >
                Try again
              </button>
              {/* Plain anchor on purpose: a full document load that needs no client router. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className={buttonVariants({ variant: "ghost" })}>
                Return to the home page
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
