import { KeyRound } from "lucide-react";
import { PublicFrame } from "@/components/public-frame";
import { buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { cn } from "@/lib/cn";
import { isSyntheticEnv } from "@/server/config";

const ERRORS: Record<string, string> = {
  signin_failed: "Sign-in did not complete. Please try again.",
  session_expired: "Your session has ended. Please sign in again.",
};

export const dynamic = "force-dynamic";

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const href = `/auth/login${sp.returnTo ? `?returnTo=${encodeURIComponent(sp.returnTo)}` : ""}`;
  const synthetic = isSyntheticEnv();
  return (
    <PublicFrame>
      <div className="flex w-full max-w-[440px] flex-col gap-5 rounded-[var(--radius-panel)] border border-line bg-surface p-8 shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between gap-3">
          <h1 className="m-0 text-[20px] font-semibold">Sign in to CallBackSurvey</h1>
          {synthetic && (
            <span className="rounded-full border border-attention-line bg-attention-soft px-2 py-0.5 text-[11px] font-semibold tracking-[0.06em] text-attention">
              SYNTHETIC
            </span>
          )}
        </div>
        <p className="m-0 text-[14px] leading-relaxed text-ink-secondary">
          Use your organisation account. You will return to the page you requested.
        </p>
        {sp.error && <Callout kind="error">{ERRORS[sp.error] ?? ERRORS.signin_failed}</Callout>}
        <a href={href} className={cn(buttonVariants({ size: "lg" }), "w-full")}>
          <KeyRound aria-hidden="true" />
          Sign in
        </a>
        {synthetic && (
          <Callout kind="info" role="note">
            Synthetic environment: you will choose a synthetic persona. No real identity is used.
          </Callout>
        )}
      </div>
    </PublicFrame>
  );
}
