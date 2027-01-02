"use client";

import {
  BadgeCheck,
  CircleCheck,
  FileText,
  Inbox,
  LayoutGrid,
  ListChecks,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Route,
  Server,
  Settings2,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { OrganisationLogo, ProductMark } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { activeHref, type NavGroup, type NavIcon } from "./nav-config";

const ICONS: Record<NavIcon, LucideIcon> = {
  cases: Inbox,
  intake: PlusCircle,
  approvals: CircleCheck,
  programs: Settings2,
  studio: ListChecks,
  library: LayoutGrid,
  selection: Route,
  playground: MessagesSquare,
  sources: Server,
  roles: ShieldCheck,
  assignments: Users,
  audit: FileText,
  integrity: BadgeCheck,
};
const KEY = "cbs.sidebar.collapsed";
const listeners = new Set<() => void>();

// Sidebar preference lives in localStorage (UI only; no server state).
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
const getSnapshot = () => window.localStorage.getItem(KEY) === "1";
const getServerSnapshot = () => false;

export function Sidebar({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  function toggle() {
    window.localStorage.setItem(KEY, collapsed ? "0" : "1");
    listeners.forEach((l) => l());
  }
  const active = activeHref(
    pathname,
    groups.flatMap((g) => g.items),
  );
  const narrow = collapsed ? "" : "max-xl:";
  return (
    // The outer column stretches to the page height (surface + border); the inner panel stays
    // pinned to the viewport while the content scrolls.
    <div
      className={cn(
        "shrink-0 border-r border-line bg-surface",
        collapsed ? "w-16" : "w-64 max-xl:w-16",
      )}
    >
      <aside
        data-collapsed={collapsed ? "true" : "false"}
        className="sticky top-0 flex h-screen w-full flex-col"
      >
        <div className="flex items-center gap-2.5 border-b border-line-soft px-3 py-3.5">
          <Link href="/" className="flex min-w-0 items-center gap-2.5 text-ink no-underline">
            <ProductMark />
            <span
              className={cn("flex min-w-0 flex-col", `${narrow}sr-only`, collapsed && "sr-only")}
            >
              <span className="text-body font-bold tracking-heading">CallBackSurvey</span>
              <span className="text-label text-ink-muted">Callback operations</span>
            </span>
          </Link>
        </div>
        <div className={cn("px-3 pt-3", collapsed ? "hidden" : "max-xl:hidden")}>
          <div className="flex items-center justify-center rounded-control border border-line-soft bg-surface-muted px-3 py-2">
            <OrganisationLogo />
          </div>
        </div>
        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2 pb-4">
          {groups.length === 0 && (
            <p className={cn("m-0 px-2.5 pt-4 text-small text-ink-muted", collapsed && "sr-only")}>
              No administration areas are available for your roles.
            </p>
          )}
          {groups.map((g) => (
            <div key={g.label} className="mt-3">
              <h2
                className={cn(
                  "m-0 px-2.5 pb-1.5 pt-2 text-label font-semibold uppercase tracking-label text-ink-muted",
                  collapsed ? "sr-only" : "max-xl:sr-only",
                )}
              >
                {g.label}
              </h2>
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {g.items.map((i) => {
                  const Icon = ICONS[i.icon];
                  const on = active === i.href;
                  const link = (
                    <Link
                      href={i.href}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex min-h-9 items-center gap-2.5 rounded-control px-2.5 text-body-sm font-medium no-underline",
                        on
                          ? "bg-brand-soft font-semibold text-brand-strong shadow-nav-active"
                          : "text-ink-2 hover:bg-neutral-soft hover:text-ink",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      <span className={cn(collapsed ? "sr-only" : "max-xl:sr-only")}>
                        {i.label}
                      </span>
                    </Link>
                  );
                  return (
                    <li key={i.href}>
                      {collapsed ? <Tooltip content={i.label}>{link}</Tooltip> : link}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-line-soft p-2 max-xl:hidden">
          <button
            type="button"
            onClick={toggle}
            aria-pressed={collapsed}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "w-full justify-start px-2.5 text-body-sm text-ink-secondary",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-4" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-4" />
            )}
            <span className={cn(collapsed && "sr-only")}>
              {collapsed ? "Expand sidebar" : "Collapse sidebar"}
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
}
