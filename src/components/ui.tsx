// Compatibility layer: older imports of "@/components/ui" now render the design-system
// components (src/components/ui/*). New code should import from the specific modules.
import type { ReactNode } from "react";
import { Callout, EmptyState as EmptyStateBase } from "./ui/feedback";

export { PageHeader } from "./ui/page";

export function StatusMessage({
  kind,
  children,
}: {
  kind: "info" | "error" | "success";
  children: ReactNode;
}) {
  return <Callout kind={kind}>{children}</Callout>;
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <EmptyStateBase title={children} action={action} />;
}

export function ScopeText({
  scope,
}: {
  scope: {
    market_codes: string[] | null;
    program_codes: string[] | null;
    source_codes: string[] | null;
  };
}) {
  const part = (label: string, v: string[] | null) => `${label}: ${v ? v.join(", ") : "all"}`;
  return (
    <span>
      {[
        part("markets", scope.market_codes),
        part("programs", scope.program_codes),
        part("sources", scope.source_codes),
      ].join(" · ")}
    </span>
  );
}
