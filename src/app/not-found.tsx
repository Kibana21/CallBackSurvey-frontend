import { SearchX } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { SystemPage } from "@/components/public-frame";
import { buttonVariants } from "@/components/ui/button";

// Rendered per request so Next.js can apply the CSP nonce (a prerendered page has none).
export default async function NotFound() {
  await connection();
  return (
    <SystemPage icon={<SearchX aria-hidden="true" />}>
      <h1 className="m-0 text-[20px] font-semibold">Page not found</h1>
      <p className="m-0 text-[14px] text-ink-secondary">
        The page or item does not exist, or it is outside your access.
      </p>
      <Link href="/" className={buttonVariants({ variant: "secondary" })}>
        Return to the home page
      </Link>
    </SystemPage>
  );
}
