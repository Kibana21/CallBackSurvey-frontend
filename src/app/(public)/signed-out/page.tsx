import { CheckCircle2 } from "lucide-react";
import { PublicFrame } from "@/components/public-frame";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default function SignedOut() {
  return (
    <PublicFrame>
      <div className="flex w-full max-w-[440px] flex-col items-start gap-4 rounded-[var(--radius-panel)] border border-line bg-surface p-8 shadow-[var(--shadow-card)]">
        <span className="flex size-10 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 aria-hidden="true" className="size-5" />
        </span>
        <h1 className="m-0 text-[20px] font-semibold">You have signed out</h1>
        <p className="m-0 text-[14px] text-ink-secondary">
          Your session has been ended and removed from this device.
        </p>
        <a href="/signin" className={buttonVariants({ variant: "secondary" })}>
          Sign in again
        </a>
      </div>
    </PublicFrame>
  );
}
