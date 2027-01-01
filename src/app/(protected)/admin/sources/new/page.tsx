import { redirect } from "next/navigation";
import { RegisterSourceForm } from "@/components/source-forms";
import { PageHeader } from "@/components/ui/page";
import { can } from "@/lib/permissions";
import { config } from "@/server/config";
import { loadMe, requireSession } from "@/server/page-data";

export default async function NewSourcePage() {
  const session = await requireSession();
  const me = await loadMe(session);
  if (!can(me, "source.admin")) redirect("/forbidden");
  return (
    <>
      <PageHeader
        title="Register a synthetic source"
        description="CP-02 registers synthetic sources only. No secrets or connection details are stored."
      />
      <RegisterSourceForm issuer={config().OIDC_ISSUER} />
    </>
  );
}
