"use client";

import { buttonVariants } from "@/components/ui/button";
import "./globals.css";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main id="main" className="flex min-h-screen items-center justify-center bg-canvas p-6">
          <div className="flex w-full max-w-md flex-col items-start gap-4 rounded-[14px] border border-line bg-surface p-8">
            <h1 className="m-0 text-[20px] font-semibold">Something went wrong</h1>
            <p role="alert" className="m-0 text-[14px] text-ink-secondary">
              An unexpected error occurred.
            </p>
            <button
              type="button"
              onClick={() => reset()}
              className={buttonVariants({ variant: "secondary" })}
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
