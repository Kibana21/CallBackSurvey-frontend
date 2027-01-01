// User-facing messages for backend problem codes (no internal detail).
export const PROBLEM_MESSAGES: Record<string, string> = {
  AUTH_REQUIRED: "Your session has ended. Please sign in again.",
  PERMISSION_DENIED: "You do not have permission to perform this action.",
  CREDENTIAL_TYPE_NOT_PERMITTED: "This credential cannot be used here.",
  SELF_ASSIGNMENT_FORBIDDEN: "You cannot grant or revoke roles for yourself or your own groups.",
  SOD_CONFLICT: "This assignment would break a separation-of-duties rule.",
  DUPLICATE_ASSIGNMENT: "An identical active assignment already exists.",
  VERSION_CONFLICT: "This item changed since you loaded it. Reload and try again.",
  ALREADY_REVOKED: "This assignment has already been revoked.",
  NOT_FOUND: "The requested item was not found.",
  METHOD_NOT_ALLOWED: "This action is not supported.",
  VALIDATION_FAILED: "Some fields are invalid. Check the highlighted fields.",
  RATE_LIMITED: "Too many requests. Please wait and try again.",
  DEPENDENCY_UNAVAILABLE: "The service is temporarily unavailable. Please try again shortly.",
  CSRF_REJECTED: "The request could not be verified. Reload the page and try again.",
  INTERNAL_ERROR: "An unexpected error occurred.",
  IDEMPOTENCY_CONFLICT:
    "This reference was already used with different content. Use a new reference for a corrected request.",
  SOURCE_INACTIVE: "This source system is disabled.",
  PROGRAM_NOT_PERMITTED:
    "This program or market is not permitted for the selected source or your scope.",
  PAYLOAD_TOO_LARGE: "The request is too large.",
  INVALID_STATE_TRANSITION: "The case cannot be cancelled in its current state.",
  ALREADY_CANCELLED: "This case has already been cancelled.",
  CANCEL_ALREADY_REQUESTED: "Cancellation has already been requested for this case.",
  DUPLICATE_SOURCE: "A source with this code already exists.",
  IDENTITY_BINDING_CONFLICT: "This machine client is already bound or is a staff client.",
};

export function problemMessage(code: string | undefined): string {
  return (code && PROBLEM_MESSAGES[code]) || PROBLEM_MESSAGES.INTERNAL_ERROR!;
}
