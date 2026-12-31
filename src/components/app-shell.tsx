import Link from "next/link";
import type { ReactNode } from "react";
import { can, type Me } from "@/lib/permissions";
import { LogoutButton } from "./logout-button";

export function AppShell({
  me,
  synthetic,
  children,
}: {
  me: Me;
  synthetic: boolean;
  children: ReactNode;
}) {
  const items = [
    { href: "/admin/access/roles", label: "Roles & permissions", perm: "access.read" },
    { href: "/admin/access/assignments", label: "Role assignments", perm: "access.read" },
    { href: "/admin/audit", label: "Audit search", perm: "audit.read" },
    { href: "/admin/audit/verify", label: "Audit integrity", perm: "audit.verify" },
  ].filter((i) => can(me, i.perm));
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      {synthetic && (
        <p className="env-banner" role="note">
          Synthetic environment — synthetic identities and data only.
        </p>
      )}
      <header className="topbar">
        <Link href="/" className="brand">
          CallBackSurvey
        </Link>
        <nav aria-label="User">
          <Link href="/me">{me.display_name ?? "My access"}</Link>
          <LogoutButton />
        </nav>
      </header>
      <div className="layout">
        <nav aria-label="Primary" className="sidenav">
          {items.length > 0 ? (
            <>
              <h2 className="nav-heading">Administration</h2>
              <ul>
                {items.map((i) => (
                  <li key={i.href}>
                    <Link href={i.href}>{i.label}</Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>No administration areas are available for your roles.</p>
          )}
        </nav>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </>
  );
}
