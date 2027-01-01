import { CheckCircle2 } from "lucide-react";
import { PublicFrame } from "@/components/public-frame";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default function SignedOut() {
  return (
    <PublicFrame>
      <div className="flex w-full max-w-[440px] flex-col items-start gap-4 rounded-panel border border-line bg-surface p-8 shadow-card">
        <span className="flex size-10 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 aria-hidden="true" className="size-5" />
        </span>
        <h1 className="m-0 text-title font-semibold">You have signed out</h1>
        <p className="m-0 text-body text-ink-secondary">
          Your session has been ended and removed from this device.
        </p>
        <a href="/signin" className={buttonVariants({ variant: "secondary" })}>
          Sign in again
        </a>
      </div>
    </PublicFrame>
  );
}
