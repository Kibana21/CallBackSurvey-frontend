import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page";
import { VerifyForm } from "@/components/verify-form";
import { can } from "@/lib/permissions";
import { loadMe, requireSession } from "@/server/page-data";

export default async function VerifyPage() {
  const me = await loadMe(await requireSession());
  if (!can(me, "audit.verify")) redirect("/forbidden");
  return (
    <>
      <PageHeader
        title="Audit integrity"
        description="Recomputes the SHA-256 hash chain over a range (maximum 100,000 events). Each verification is audited."
      />
      <VerifyForm />
    </>
  );
}
