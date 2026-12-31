export const dynamic = "force-dynamic";

import Link from "next/link";

export default function Forbidden() {
  return (
    <main id="main" className="centered">
      <h1>Access denied</h1>
      <p role="alert">You do not have permission to view this page.</p>
      <p>
        <Link href="/">Return to the home page</Link>
      </p>
    </main>
  );
}
