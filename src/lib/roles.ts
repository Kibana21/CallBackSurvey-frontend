// Shared (server + client) role codes, matching the contract RoleCode enum.
export const ROLES = [
  "OPERATIONS_OFFICER",
  "SURVEY_MAKER",
  "SURVEY_CHECKER",
  "COMPLIANCE_REVIEWER",
  "SUPERVISOR",
  "PLATFORM_ADMIN",
  "AUDITOR",
] as const;
export type RoleCode = (typeof ROLES)[number];
