import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { CsrfProvider } from "@/components/csrf";
import { isSyntheticEnv } from "@/server/config";
import { loadMe, requireSession } from "@/server/page-data";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const me = await loadMe(session);
  return (
    <CsrfProvider token={session.csrfToken}>
      <AppShell me={me} synthetic={isSyntheticEnv()}>
        {children}
      </AppShell>
    </CsrfProvider>
  );
}
