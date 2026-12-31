# CallBackSurvey-frontend

The Next.js and TypeScript operations portal and backend-for-frontend (BFF) for CallBackSurvey. Staff sign in with enterprise OIDC through the BFF, which keeps sessions server-side. The browser never holds tokens.

**Status:** CP-01 (sign-in shell, access administration, audit viewer) is planned but not yet implemented. The repository currently contains only instruction documents.

- Requirements, contracts and decisions: `../CallBackSurvey-specs` (authoritative).
- Engineering rules: [AGENTS.md](AGENTS.md).
- CP-01 plan: `../CallBackSurvey-specs/08-delivery/plans/CP-01-implementation-plan.md`.

## Local prerequisites (CP-01)

- Node.js Active LTS (see `.nvmrc` once scaffolded) and `pnpm`
- Running `CallBackSurvey-backend` (API and synthetic issuer) and the same local PostgreSQL configured through `APP_DATABASE_URL`
- The sibling checkout `../CallBackSurvey-specs`

## Quick start (available after batch CP-01A/D)

```bash
pnpm install
pnpm gen:api        # generate API types from ../CallBackSurvey-specs/04-contracts/openapi.yaml
cp .env.example .env.local   # set APP_DATABASE_URL (same value as the backend), BFF_SESSION_KEY and issuer client settings; never commit
pnpm dev            # http://localhost:3000
pnpm check          # lint, types, format, unit/component tests, security
pnpm e2e            # Playwright E2E + accessibility against the local test environment
```

Synthetic sign-in is available only in `local` and `test` environments. Enterprise OIDC activation is a separate prerequisite (OD-001).
