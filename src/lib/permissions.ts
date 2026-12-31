// Rendering helper only — the backend is the security control (AGENTS.md §4).
export type Me = {
  display_name: string | null;
  auth_mode: "OIDC" | "SYNTHETIC";
  effective_permissions: { permission: string }[];
};

export function can(me: Me | null | undefined, permission: string): boolean {
  return !!me?.effective_permissions.some((p) => p.permission === permission);
}
