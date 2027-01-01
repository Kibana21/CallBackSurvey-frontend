// Navigation: only delivered features; each entry is gated by an effective permission
// (usability only; the backend enforces authorisation).
export type NavIcon =
  "cases" | "intake" | "sources" | "roles" | "assignments" | "audit" | "integrity";
export type NavItem = { href: string; label: string; perm: string; icon: NavIcon };
export type NavGroup = { label: string; items: NavItem[] };
export type Crumb = { label: string; href?: string };

export const NAV: NavGroup[] = [
  {
    label: "Operations",
    items: [
      { href: "/cases", label: "Callback cases", perm: "case.read", icon: "cases" },
      { href: "/cases/new", label: "New synthetic intake", perm: "case.create", icon: "intake" },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/admin/sources", label: "Source systems", perm: "source.read", icon: "sources" },
      {
        href: "/admin/access/roles",
        label: "Roles & permissions",
        perm: "access.read",
        icon: "roles",
      },
      {
        href: "/admin/access/assignments",
        label: "Role assignments",
        perm: "access.read",
        icon: "assignments",
      },
      { href: "/admin/audit", label: "Audit search", perm: "audit.read", icon: "audit" },
      {
        href: "/admin/audit/verify",
        label: "Audit integrity",
        perm: "audit.verify",
        icon: "integrity",
      },
    ],
  },
];

const OPS: Crumb = { label: "Operations" };
const ADMIN: Crumb = { label: "Administration" };
const CASES: Crumb = { label: "Callback cases", href: "/cases" };
const SOURCES: Crumb = { label: "Source systems", href: "/admin/sources" };
const ASSIGN: Crumb = { label: "Role assignments", href: "/admin/access/assignments" };

const ROUTES: [RegExp, (m: RegExpMatchArray) => Crumb[]][] = [
  [/^\/$/, () => [{ label: "Home" }]],
  [/^\/me$/, () => [{ label: "My access" }]],
  [/^\/cases$/, () => [OPS, { label: "Callback cases" }]],
  [/^\/cases\/new$/, () => [OPS, CASES, { label: "New synthetic intake" }]],
  [/^\/cases\/([^/]+)$/, () => [OPS, CASES, { label: "Case" }]],
  [
    /^\/cases\/([^/]+)\/context$/,
    (m) => [OPS, CASES, { label: "Case", href: `/cases/${m[1]}` }, { label: "Full context" }],
  ],
  [/^\/admin\/sources$/, () => [ADMIN, { label: "Source systems" }]],
  [/^\/admin\/sources\/new$/, () => [ADMIN, SOURCES, { label: "Register source" }]],
  [/^\/admin\/sources\/[^/]+$/, () => [ADMIN, SOURCES, { label: "Source" }]],
  [/^\/admin\/access\/roles$/, () => [ADMIN, { label: "Roles & permissions" }]],
  [/^\/admin\/access\/assignments$/, () => [ADMIN, { label: "Role assignments" }]],
  [/^\/admin\/access\/assignments\/new$/, () => [ADMIN, ASSIGN, { label: "Grant role" }]],
  [/^\/admin\/access\/assignments\/[^/]+$/, () => [ADMIN, ASSIGN, { label: "Assignment" }]],
  [/^\/admin\/audit$/, () => [ADMIN, { label: "Audit search" }]],
  [/^\/admin\/audit\/verify$/, () => [ADMIN, { label: "Audit integrity" }]],
];

export function breadcrumbsFor(pathname: string): Crumb[] {
  for (const [re, fn] of ROUTES) {
    const m = pathname.match(re);
    if (m) return fn(m);
  }
  return [];
}

/** Longest matching item is active (so /cases/new does not also highlight /cases). */
export function activeHref(pathname: string, items: NavItem[]): string | null {
  const matches = items.filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  matches.sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.href ?? null;
}
