import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="centered">
      <h1>Page not found</h1>
      <p>
        <Link href="/">Return to the home page</Link>
      </p>
    </main>
  );
}
