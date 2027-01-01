import {
  ArrowRight,
  BadgeCheck,
  FileText,
  Inbox,
  PlusCircle,
  Server,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { DetailItem, DetailList, PageHeader } from "@/components/ui/page";
import { can } from "@/lib/permissions";
import { loadMe, requireSession } from "@/server/page-data";

// Only delivered areas the user may use (design-system VAC-10). No fabricated metrics.
const AREAS: { href: string; title: string; text: string; perm: string | null; icon: ReactNode }[] =
  [
    {
      href: "/cases",
      title: "Callback cases",
      text: "Worklist of cases in your scope, with status, assignment and timeline.",
      perm: "case.read",
      icon: <Inbox />,
    },
    {
      href: "/cases/new",
      title: "New synthetic intake",
      text: "Submit a synthetic callback request using the program's schema.",
      perm: "case.create",
      icon: <PlusCircle />,
    },
    {
      href: "/admin/sources",
      title: "Source systems",
      text: "Registered systems that may submit callback requests, and their grants.",
      perm: "source.read",
      icon: <Server />,
    },
    {
      href: "/admin/access/roles",
      title: "Roles & permissions",
      text: "The approved role, permission and scope matrix.",
      perm: "access.read",
      icon: <ShieldCheck />,
    },
    {
      href: "/admin/access/assignments",
      title: "Role assignments",
      text: "Who holds which role, in which scope.",
      perm: "access.read",
      icon: <Users />,
    },
    {
      href: "/admin/audit",
      title: "Audit search",
      text: "Search the append-only audit log.",
      perm: "audit.read",
      icon: <FileText />,
    },
    {
      href: "/admin/audit/verify",
      title: "Audit integrity",
      text: "Verify the audit hash chain.",
      perm: "audit.verify",
      icon: <BadgeCheck />,
    },
    {
      href: "/me",
      title: "My access",
      text: "Your roles, scopes and effective permissions.",
      perm: null,
      icon: <UserRound />,
    },
  ];

export default async function Home() {
  const me = await loadMe(await requireSession());
  const areas = AREAS.filter((a) => a.perm === null || can(me, a.perm));
  const roles = [...new Set(me.role_assignments.map((a) => a.role_code))];
  return (
    <>
      <PageHeader
        title="Welcome"
        description={`Signed in as ${me.display_name ?? "a synthetic user"}. Areas available to your roles.`}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {areas.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className="group flex min-h-32 flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5 text-ink no-underline shadow-[var(--shadow-card)] hover:border-brand hover:text-ink"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-brand-soft text-brand-strong [&_svg]:size-[18px]">
              {a.icon}
            </span>
            <span className="flex items-center gap-1.5 text-[14.5px] font-semibold">
              {a.title}
              <ArrowRight
                aria-hidden="true"
                className="size-4 opacity-0 transition-opacity group-hover:opacity-100"
              />
            </span>
            <span className="text-[13px] leading-5 text-ink-secondary">{a.text}</span>
          </Link>
        ))}
      </div>
      <Card className="flex flex-col gap-4 p-5">
        <CardHeader
          title="Your access"
          actions={
            <Link href="/me" className="text-[13px]">
              View my access
            </Link>
          }
        />
        {me.role_assignments.length === 0 ? (
          <EmptyState title="You have no role assignments.">
            Ask an administrator to grant a role.
          </EmptyState>
        ) : (
          <DetailList>
            <DetailItem label="Roles">{roles.join(", ")}</DetailItem>
            <DetailItem label="Role assignments">{me.role_assignments.length}</DetailItem>
            <DetailItem label="Sign-in">
              {me.auth_mode === "SYNTHETIC"
                ? "Synthetic sign-in (local/test)"
                : "Enterprise sign-in"}
            </DetailItem>
          </DetailList>
        )}
      </Card>
    </>
  );
}
