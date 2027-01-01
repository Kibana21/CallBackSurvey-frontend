import "server-only";

// Display names of colleagues, for business-facing screens (owner correction, 1 Jan 2027).
//
// The platform keeps no staff directory: the backend stores opaque principal references only,
// and audit records never hold a name. The one approved source of a name is the identity
// provider's `name` claim, which each signed-in user already presents. This module remembers
// that name for the people this server has seen sign in, in memory only, so that "who changed
// this" can be shown as a name. Nothing is stored, nothing is looked up elsewhere, and when a
// name is not known the caller falls back to a neutral reference. Audit and the API keep using
// the stable reference.
const MAX_PEOPLE = 5000;
const seen = new Map<string, string>();

/** Remember the signed-in user's own display name against their stable reference. */
export function rememberPerson(principalId: string, displayName: string | null | undefined): void {
  const name = displayName?.trim();
  if (!name) return;
  const ref = `principal:${principalId}`;
  seen.delete(ref);
  seen.set(ref, name.slice(0, 128));
  if (seen.size > MAX_PEOPLE) seen.delete(seen.keys().next().value as string);
}

/** Known names for the given references only (never the whole list). */
export function peopleNames(refs: Iterable<string | null | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const ref of refs) {
    const name = ref ? seen.get(ref) : undefined;
    if (ref && name) out[ref] = name;
  }
  return out;
}
