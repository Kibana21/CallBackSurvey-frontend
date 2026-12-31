import type { ReactNode } from "react";

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      {children}
    </header>
  );
}

export function StatusMessage({
  kind,
  children,
}: {
  kind: "info" | "error" | "success";
  children: ReactNode;
}) {
  const label = kind === "error" ? "Error:" : kind === "success" ? "Done:" : "Note:";
  return (
    <p className={`status status-${kind}`} role={kind === "error" ? "alert" : "status"}>
      <strong>{label}</strong> {children}
    </p>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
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
