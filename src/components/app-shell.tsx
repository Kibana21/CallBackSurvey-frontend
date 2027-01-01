import type { ReactNode } from "react";
import { can, type Me } from "@/lib/permissions";
import { Header } from "./shell/header";
import { NAV } from "./shell/nav-config";
import { Sidebar } from "./shell/sidebar";

/** Application shell: permission-gated sidebar, breadcrumb header, account menu (design-system §4). */
export function AppShell({
  me,
  synthetic,
  children,
}: {
  me: Me;
  synthetic: boolean;
  children: ReactNode;
}) {
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(me, i.perm)) })).filter(
    (g) => g.items.length > 0,
  );
  return (
    <>
      <a
        href="#main"
        className="skip-link absolute -left-[999px] top-2 z-50 rounded-md bg-surface px-3 py-2 text-[13px] font-semibold shadow-[var(--shadow-overlay)] focus:left-2"
      >
        Skip to main content
      </a>
      <div className="flex min-h-screen">
        <Sidebar groups={groups} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header displayName={me.display_name} synthetic={synthetic} />
          <main
            id="main"
            tabIndex={-1}
            className="flex w-full max-w-[1280px] flex-1 flex-col gap-5 p-7 outline-none max-md:p-4"
          >
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
