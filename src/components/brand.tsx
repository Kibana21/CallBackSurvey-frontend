import { cn } from "@/lib/cn";

/** CallBackSurvey product mark (original). */
export function ProductMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      role="img"
      aria-label="CallBackSurvey"
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="36" height="36" rx="9" fill="var(--color-brand)" />
      <path
        d="M24 12.5a8 8 0 1 0 0 11"
        fill="none"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="25.5" cy="18" r="2.2" fill="#ffd1d9" />
    </svg>
  );
}

/** Organisation brand slot: owner-supplied, authorised asset in public/brand/ (design-system §1). */
export function OrganisationLogo({ className }: { className?: string }) {
  return (
    // Plain <img>: next/image server-renders an inline style attribute that the strict CSP blocks.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/organisation-logo.svg"
      alt="Organisation logo"
      width={48}
      height={32}
      className={cn("h-8 w-auto shrink-0", className)}
    />
  );
}
