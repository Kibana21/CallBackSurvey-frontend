"use client";

import { useState } from "react";
import { bffPost, useCsrf } from "./csrf";

export function LogoutButton() {
  const csrf = useCsrf();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        className="link-button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const { status, data } = await bffPost("/auth/logout", csrf, {});
          if (status === 200 && typeof data.redirect === "string") {
            window.location.replace(data.redirect);
            return;
          }
          setBusy(false);
          setFailed(true); // never pretend sign-out succeeded
        }}
      >
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {failed && <span role="alert">Sign-out failed. Reload the page and try again.</span>}
    </>
  );
}
