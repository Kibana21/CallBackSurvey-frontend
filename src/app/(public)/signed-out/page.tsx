export const dynamic = "force-dynamic";

export default function SignedOut() {
  return (
    <main id="main" className="centered">
      <h1>You have signed out</h1>
      <p>
        <a href="/signin">Sign in again</a>
      </p>
    </main>
  );
}
