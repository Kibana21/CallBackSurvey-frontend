"use client";

import { useState } from "react";
import { bffPost, useCsrf } from "./csrf";

/** Sign-out via the BFF (AC-F001-021); never pretends sign-out succeeded. */
export function useLogout() {
  const csrf = useCsrf();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function logout() {
    setBusy(true);
    setFailed(false);
    const { status, data } = await bffPost("/auth/logout", csrf, {});
    if (status === 200 && typeof data.redirect === "string") {
      window.location.replace(data.redirect);
      return;
    }
    setBusy(false);
    setFailed(true);
  }
  return { logout, busy, failed };
}

export function LogoutFailed() {
  return (
    <span role="alert" className="text-[12.5px] font-medium text-danger">
      Sign-out failed. Reload the page and try again.
    </span>
  );
}
