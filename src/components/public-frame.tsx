import type { ReactNode } from "react";
import { OrganisationLogo, ProductMark } from "./brand";

/** Split layout for sign-in and signed-out pages: brand panel + content (design-system §5). */
export function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-wrap bg-canvas">
      <section className="flex flex-[1_1_480px] flex-col justify-between gap-10 border-r border-t-[3px] border-line border-t-brand bg-surface px-16 py-14 max-md:px-6 max-md:py-8">
        <div className="flex items-center gap-3.5">
          <ProductMark className="size-9" />
          <div className="flex flex-col">
            <span className="text-[17px] font-semibold tracking-[-0.01em]">CallBackSurvey</span>
            <span className="text-[12px] text-ink-muted">Callback and survey operations</span>
          </div>
          <OrganisationLogo className="ml-auto h-10" />
        </div>
        <div className="flex max-w-[460px] flex-col gap-4 max-md:hidden">
          <p className="m-0 text-[32px] font-semibold leading-tight tracking-[-0.02em] text-ink">
            Every callback, traceable from request to review.
          </p>
          <p className="m-0 text-[15px] leading-relaxed text-ink-secondary">
            Receive verified callback requests from your systems, run structured surveys, and keep a
            complete, auditable record of every case.
          </p>
        </div>
        <p className="m-0 text-[12px] text-ink-muted">
          Access is limited to authorised staff. Activity is recorded in the audit log.
        </p>
      </section>
      <main
        id="main"
        className="flex min-w-0 flex-[999_1_520px] flex-col items-center justify-center gap-6 px-16 py-14 max-md:px-6"
      >
        {children}
      </main>
    </div>
  );
}

/** Centered single-card layout for system pages (forbidden, not found, global error). */
export function SystemPage({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <main id="main" className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="flex w-full max-w-md flex-col items-start gap-4 rounded-[var(--radius-panel)] border border-line bg-surface p-8 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3">
          <ProductMark />
          <span className="text-[14.5px] font-semibold">CallBackSurvey</span>
        </div>
        <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-brand-strong [&_svg]:size-5">
          {icon}
        </span>
        {children}
      </div>
    </main>
  );
}
