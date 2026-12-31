import { isSyntheticEnv } from "@/server/config";

const ERRORS: Record<string, string> = {
  signin_failed: "Sign-in did not complete. Please try again.",
  session_expired: "Your session has ended. Please sign in again.",
};

export const dynamic = "force-dynamic";

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const href = `/auth/login${sp.returnTo ? `?returnTo=${encodeURIComponent(sp.returnTo)}` : ""}`;
  return (
    <main id="main" className="centered">
      <h1>Sign in to CallBackSurvey</h1>
      {isSyntheticEnv() && (
        <p className="env-banner" role="note">
          Synthetic environment: you will choose a synthetic persona. No real identity is used.
        </p>
      )}
      {sp.error && (
        <p role="alert" className="status status-error">
          {ERRORS[sp.error] ?? ERRORS.signin_failed}
        </p>
      )}
      <a className="button" href={href}>
        Sign in
      </a>
    </main>
  );
}
