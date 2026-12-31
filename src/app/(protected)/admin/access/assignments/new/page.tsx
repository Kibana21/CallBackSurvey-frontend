import { redirect } from "next/navigation";
import { GrantForm } from "@/components/grant-form";
import { PageHeader } from "@/components/ui";
import { can } from "@/lib/permissions";
import { loadMe, requireSession } from "@/server/page-data";

export default async function NewAssignmentPage() {
  const me = await loadMe(await requireSession());
  if (!can(me, "access.admin")) redirect("/forbidden");
  return (
    <section>
      <PageHeader title="Grant role" />
      <p>
        Grants are audited. You cannot grant roles to yourself or your own groups, and
        separation-of-duty rules apply.
      </p>
      <GrantForm organisationCode={me.organisation_code} />
    </section>
  );
}
