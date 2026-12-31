import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { loadMe, requireSession } from "@/server/page-data";

export default async function Home() {
  const me = await loadMe(await requireSession());
  return (
    <section>
      <PageHeader title="Welcome" />
      <p>
        Signed in as {me.display_name ?? "a synthetic user"} (
        {me.auth_mode === "SYNTHETIC" ? "synthetic sign-in" : "enterprise sign-in"}).
      </p>
      <p>
        You hold {me.role_assignments.length} role assignment(s).{" "}
        <Link href="/me">View my access</Link>.
      </p>
    </section>
  );
}
