// Navigation: only delivered features; each entry is gated by an effective permission
// (usability only; the backend enforces authorisation).
export type NavIcon =
  | "cases"
  | "intake"
  | "approvals"
  | "programs"
  | "studio"
  | "library"
  | "selection"
  | "playground"
  | "sources"
  | "roles"
  | "assignments"
  | "audit"
  | "integrity";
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
  // Authoring: Survey Studio and the Module library (Milestone 2), Survey selection (Milestone 3).
  // Navigation shows delivered features only (navigation.md, VAC-10).
  {
    label: "Authoring",
    items: [
      { href: "/studio", label: "Survey Studio", perm: "survey.read", icon: "studio" },
      { href: "/library", label: "Module library", perm: "survey.read", icon: "library" },
      { href: "/selection", label: "Survey selection", perm: "program.read", icon: "selection" },
      // One entry for CP-04: test a survey as a conversation and read its conversation flow.
      // Anyone who may read surveys sees the flow; starting a test needs the test permission,
      // which the page checks (and the service enforces).
      {
        href: "/playground",
        label: "Conversation Playground",
        perm: "survey.read",
        icon: "playground",
      },
    ],
  },
  {
    label: "Review",
    items: [{ href: "/approvals", label: "Approvals", perm: "survey.read", icon: "approvals" }],
  },
  {
    label: "Program setup",
    items: [{ href: "/setup/programs", label: "Programs", perm: "program.read", icon: "programs" }],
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

const REVIEW: Crumb = { label: "Review" };
const APPROVALS: Crumb = { label: "Approvals", href: "/approvals" };
const SETUP: Crumb = { label: "Program setup" };
const PROGRAMS: Crumb = { label: "Programs", href: "/setup/programs" };
const program = (m: RegExpMatchArray): Crumb => ({
  label: "Program",
  href: `/setup/programs/${m[1]}`,
});

const AUTHORING: Crumb = { label: "Authoring" };
const STUDIO: Crumb = { label: "Survey Studio", href: "/studio" };
const LIBRARY: Crumb = { label: "Module library", href: "/library" };
const SELECTION: Crumb = { label: "Survey selection", href: "/selection" };

const PLAYGROUND: Crumb = { label: "Conversation Playground", href: "/playground" };

const ROUTES: [RegExp, (m: RegExpMatchArray) => Crumb[]][] = [
  [/^\/playground$/, () => [AUTHORING, { label: "Conversation Playground" }]],
  [/^\/playground\/tests\/[^/]+$/, () => [AUTHORING, PLAYGROUND, { label: "Test conversation" }]],
  [/^\/playground\/flow\/[^/]+$/, () => [AUTHORING, PLAYGROUND, { label: "Conversation flow" }]],
  [/^\/studio$/, () => [AUTHORING, { label: "Survey Studio" }]],
  [/^\/studio\/surveys\/[^/]+$/, () => [AUTHORING, STUDIO, { label: "Survey" }]],
  [/^\/studio\/styles\/[^/]+$/, () => [AUTHORING, STUDIO, { label: "Conversation style" }]],
  [/^\/library$/, () => [AUTHORING, { label: "Module library" }]],
  [/^\/library\/[^/]+$/, () => [AUTHORING, LIBRARY, { label: "Library module" }]],
  [/^\/selection$/, () => [AUTHORING, { label: "Survey selection" }]],
  [/^\/selection\/[^/]+$/, () => [AUTHORING, SELECTION, { label: "Rules" }]],
  [
    /^\/selection\/([^/]+)\/simulator$/,
    (m) => [
      AUTHORING,
      SELECTION,
      { label: "Rules", href: `/selection/${m[1]}` },
      { label: "Try an example" },
    ],
  ],
  [/^\/approvals$/, () => [REVIEW, { label: "Approvals" }]],
  [/^\/approvals\/[^/]+$/, () => [REVIEW, APPROVALS, { label: "Review" }]],
  [/^\/setup\/programs$/, () => [SETUP, { label: "Programs" }]],
  [/^\/setup\/programs\/([^/]+)$/, () => [SETUP, PROGRAMS, { label: "Program" }]],
  [
    /^\/setup\/programs\/([^/]+)\/fields$/,
    (m) => [SETUP, PROGRAMS, program(m), { label: "Customer fields" }],
  ],
  [
    /^\/setup\/programs\/([^/]+)\/calculated$/,
    (m) => [SETUP, PROGRAMS, program(m), { label: "Calculated fields" }],
  ],
  [
    /^\/setup\/programs\/([^/]+)\/history$/,
    (m) => [SETUP, PROGRAMS, program(m), { label: "History" }],
  ],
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
