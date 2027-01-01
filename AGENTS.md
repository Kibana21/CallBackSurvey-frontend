# AGENTS.md — CallBackSurvey-frontend

Primary engineering instructions for this repository. `CLAUDE.md` points here.

## 1. Responsibilities

This repository holds the Next.js (App Router) and TypeScript operations portal **and** its backend-for-frontend (BFF).

The BFF owns:

- the OIDC sign-in, callback and sign-out routes (`/auth/*`);
- server-side sessions in the `callbacksurvey.bff_sessions` table (migrations are owned by `CallBackSurvey-backend`), reached through the same `APP_DATABASE_URL`, adapted server-side to the `pg` URL format (ADR-016);
- CSRF protection;
- server-side calls to the FastAPI backend.

The browser never receives tokens and never calls the backend directly.

It contains no business rules, scoring or state transitions. The backend is authoritative. It is not a CRM or customer-master UI.

## 2. Specification authority

- Source of truth: `CallBackSurvey-specs`, configured as `CALLBACKSURVEY_SPECS_PATH` (default `../CallBackSurvey-specs`). Never copy specification content into this repository. `SPECS_REVISION` records the specs revision being implemented.
- CP-01 navigation:
  - `05-features/F001-security/` (AC-F001-001..024)
  - `02-architecture/frontend-architecture.md` (BFF design)
  - `02-architecture/security-architecture.md`
  - `02-architecture/access-control-model.md`
  - `06-ui-ux/` (screens, navigation, design principles)
  - `04-contracts/openapi.yaml` (CP-01 operations)
  - ADR-012/015/016
  - `08-delivery/plans/CP-01-implementation-plan.md`
- API types are **generated** from the specs OpenAPI (`pnpm gen:api`). Never hand-edit them or invent endpoints. If the specs are ambiguous, stop and raise it.

## 3. Checkpoint discipline

- Build only the active checkpoint's screens and flows, in the approved batch order. Show navigation only for delivered features the user is authorised to use.
- Do not add frameworks, UI kits, state libraries or infrastructure beyond the approved plan without approval.
- **No git commits, pushes or remote operations** unless explicitly asked. No CI/CD or host-specific workflow files (ADR-015).

## 4. Architecture boundaries

- `src/app/` holds routes and layouts. `src/server/` holds server-only code: config, OIDC, session store, crypto, CSRF, backend client. Every module there imports `server-only`. `src/components/` holds presentational components. `src/lib/` holds shared client-safe helpers and generated API types.
- Data reads happen in server components through `src/server/backend.ts`. Mutations go through BFF route handlers under `/bff/*`, which enforce the Origin check and the anti-CSRF token.
- Permission-based rendering uses the effective permissions from `GET /api/v1/me`. It is a usability feature only, never the security control.

## 5. Coding standards and naming

- TypeScript `strict` with no `any` except at generated boundaries. ESLint (Next.js config plus jsx-a11y) clean, `tsc --noEmit` clean, Prettier formatting.
- Components in PascalCase, files in kebab-case, route segments as specified in the plan.
- Accessibility (NFR-ACC-001): semantic HTML, labelled controls, visible focus, keyboard operability, and status shown as text, not colour alone.
- Every page has explicit loading, empty, error, forbidden and unavailable states. Missing data is shown as missing, never faked.
- No PII in client logs or analytics. Use no third-party scripts.

## 6. Security restrictions

- Never touch `../GoogleLive/` or its credential file. Never commit secrets. `.env*` files other than `.env.example` are gitignored.
- `APP_DATABASE_URL` is read only in `src/server/` modules (which import `server-only`). It must never appear in client bundles, `NEXT_PUBLIC_*` variables, logs or error output. E2E tests use only the derived `callbacksurvey_test` URL.
- Session cookie: `__Host-cbs_session` with `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` and no `Domain`. Protected pages send `Cache-Control: no-store`.
- Synthetic sign-in works only when `APP_ENV` is `local` or `test`. Any other environment must refuse to start if it is enabled.
- No real customer data, AI provider access or telephony.

## 7. Testing expectations

- Vitest + Testing Library for components, the server session/CSRF modules and permission-based rendering.
- Playwright + axe-core for E2E and accessibility, run against a local backend, the synthetic issuer and the PostgreSQL **test** database only.
- Every test file names the AC/TC IDs it covers. Never report results that were not produced by an actual run.

## 8. Dependency management

`pnpm` with a committed lockfile. Node.js Active LTS, pinned in `.nvmrc` and `engines`. New dependencies need plan approval. Run `pnpm security` after any change.

## 9. Local commands (available from batch CP-01A)

| Purpose                        | Command                                      |
| ------------------------------ | -------------------------------------------- |
| Install                        | `pnpm install`                               |
| Generate API types from specs  | `pnpm gen:api`                               |
| Start dev server               | `pnpm dev` (http://localhost:3000)           |
| Lint / types / format          | `pnpm lint`, `pnpm typecheck`, `pnpm format` |
| Unit/component tests           | `pnpm test`                                  |
| Playwright E2E + accessibility | `pnpm e2e`                                   |
| Security checks                | `pnpm security`                              |
| Full local quality gate        | `pnpm check` (then `pnpm e2e`)               |

## 10. Definition of done

Same as the backend `AGENTS.md` §11:

- mapped ACs demonstrated by tests that pass when run locally;
- UI/UX compliance per design-system §7 G-7: VACs met, design-system tests passing, zero CSP violations, and screenshots of every new or changed screen captured and inspected by eye (G-8) (§11);
- `pnpm check` and `pnpm e2e` exit 0 on a clean checkout;
- generated API types match the pinned specs revision;
- evidence recorded;
- owner approval. Agents never self-accept.

## 11. Design system and visual quality (mandatory)

The approved design system `CallBackSurvey-specs/06-ui-ux/design-system.md` ("Harbour", light, crimson accent) is the authoritative UI/UX specification. Its **§7 Governance (G-1..G-10) is binding** for every screen and checkpoint; the rules below are how it is implemented in this repository.

- **No parallel visual systems (G-4).** No independent theme, alternative component or UI library, or inconsistent page layout without the owner's explicit approval.
- **Extend, don't isolate (G-5).** If a screen needs something new, add or extend a shared component in `src/components/ui/` (and a token in `@theme` if needed), and record it in design-system §3/§4 in the same change. No page-specific styling.

- **Stack (owner-authorised):** Tailwind CSS v4 (tokens in the `@theme` block of `src/app/globals.css`), shadcn-pattern components in `src/components/ui/` built on Radix UI where behaviour matters, Lucide React icons, and self-hosted Inter through `next/font/local`. Add no other UI libraries.
- **Use the shared components.** Build pages from `src/components/ui/`:
  - `PageHeader`, `Card`, `CardHeader`, `SectionLabel`, `DetailList`;
  - `TableCard`/`Table`, `StatusPill`/`toneFor`, `Tag`, `Field`;
  - `Callout`, `EmptyState`, `Skeleton`, `LinkTabs`, `Button`/`buttonVariants`, `DropdownMenu`, `Tooltip`.

  Reuse the existing patterns:
  - **pagination:** the `TableCard` footer with a "Next page"/"Older events" cursor link, with no invented totals;
  - **confirmations:** `Callout kind="success"` (`role="status"`);
  - **loading:** `Skeleton` and a route `loading.tsx`;
  - **empty states:** `EmptyState` with a next action;
  - **errors:** `Callout kind="error"` and the route/global error boundaries;
  - **dialogs:** a native `<dialog>` with a structured reason select, as in `cancel-dialog.tsx` and `revoke-dialog.tsx`. When a third dialog is needed, extract a shared `ui/dialog` first (G-5).

  Native controls use `.control` or `.check`; buttons use `Button` or `buttonVariants`. `tests/unit/design-system.test.ts` enforces this (VAC-04).

- **Typography, colours, radii and shadows come only from the tokens.** Use the type tokens `text-display|title|heading|body|body-sm|small|caption|label` and the named `tracking-*`, `rounded-*` and `shadow-*` tokens. Never use arbitrary values such as `text-[13px]` and never hard-code hex values. `tests/unit/design-system.test.ts` enforces this (VAC-01); documented exceptions live in that file. Register any new token with `tailwind-merge` in `src/lib/cn.ts`. Status is always shown as text plus colour.
- **Application shell:** `AppShell`, with a sidebar whose navigation comes from `src/components/shell/nav-config.ts` and is filtered by effective permissions. Add a navigation item only for a delivered feature, with its permission. Never show unavailable features, placeholder screens or fabricated metrics (VAC-10).
- **CSP stays strict.** Follow these rules:
  - no `'unsafe-inline'` and no server-rendered `style=` attributes, so no `next/image` for brand assets;
  - no Radix features that inject `<style>` tags (use the non-modal menu variant);
  - every route is rendered dynamically so the nonce applies.

  E2E fails on any CSP violation in the browser console (`e2e/fixtures.ts`).

- **The organisation brand slot** (`public/brand/organisation-logo.svg`) is a local recreation used at the owner's request. Replace it with the official asset before any wider use.
- **Validation tests (G-6):** preserve and extend `tests/unit/design-system.test.ts`, `tests/unit/cn.test.ts`, the E2E CSP fixture and the navigation-gating tests whenever the system grows. Never weaken them to make a change pass.
- **Visual review (G-8):** add every new screen, with its empty, error and dialog states where they exist, to `e2e/screens.spec.ts`. After any UI change, run `pnpm e2e`. `e2e/screens.spec.ts` writes full-page screenshots of every screen to `.local/screenshots/` at 1280, 1440 and 1920 px, plus 1024 and 390 px for the key screens. Inspect them by eye before reporting the work as done.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
