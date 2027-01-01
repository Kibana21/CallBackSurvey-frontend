import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { SystemPage } from "@/components/public-frame";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default function Forbidden() {
  return (
    <SystemPage icon={<ShieldAlert aria-hidden="true" />}>
      <h1 className="m-0 text-[20px] font-semibold">Access denied</h1>
      <p role="alert" className="m-0 text-[14px] text-ink-secondary">
        You do not have permission to view this page.
      </p>
      <Link href="/" className={buttonVariants({ variant: "secondary" })}>
        Return to the home page
      </Link>
    </SystemPage>
  );
}
