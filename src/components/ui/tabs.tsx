import Link from "next/link";
import { cn } from "@/lib/cn";

/** Link-based tabs (server-rendered, keyboard-native; aria-current marks the active tab). */
export function LinkTabs({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label} className="tabs flex flex-wrap gap-1 border-b border-line">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.active ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-3.5 py-2.5 text-body-sm font-medium no-underline",
            i.active
              ? "border-brand font-semibold text-brand-strong"
              : "border-transparent text-ink-secondary hover:text-ink",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
