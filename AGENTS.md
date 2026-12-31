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
- `pnpm check` and `pnpm e2e` exit 0 on a clean checkout;
- generated API types match the pinned specs revision;
- evidence recorded;
- owner approval. Agents never self-accept.
