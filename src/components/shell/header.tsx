"use client";

import { ChevronDown, ChevronRight, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutFailed, useLogout } from "@/components/logout-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";
import { breadcrumbsFor } from "./nav-config";

function initials(name: string | null): string {
  const parts = (name ?? "User")
    .replace(/^Synthetic\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "U"
  );
}

export function Header({
  displayName,
  synthetic,
}: {
  displayName: string | null;
  synthetic: boolean;
}) {
  const pathname = usePathname();
  const crumbs = breadcrumbsFor(pathname);
  const { logout, busy, failed } = useLogout();
  return (
    <header className="sticky top-0 z-30 flex h-15 shrink-0 items-center gap-4 border-b-2 border-brand bg-surface px-7 max-md:px-4">
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0 text-body-sm">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li
                key={`${c.label}-${i}`}
                // A narrow screen has room for where you are and the level above it.
                className={cn(
                  "flex items-center gap-1.5",
                  i < crumbs.length - 2 && "max-md:hidden",
                )}
              >
                {last ? (
                  <span aria-current="page" className="font-semibold text-ink">
                    {c.label}
                  </span>
                ) : c.href ? (
                  <Link href={c.href} className="text-ink-secondary no-underline hover:text-ink">
                    {c.label}
                  </Link>
                ) : (
                  <span className="text-ink-secondary">{c.label}</span>
                )}
                {!last && <ChevronRight aria-hidden="true" className="size-3.5 text-ink-muted" />}
              </li>
            );
          })}
        </ol>
      </nav>
      <div className="ml-auto flex items-center gap-3">
        {synthetic && (
          <p
            role="note"
            className="m-0 rounded-full border border-attention-line bg-attention-soft px-2.5 py-0.5 text-label font-semibold tracking-chip text-attention max-sm:hidden"
          >
            <span aria-hidden="true">SYNTHETIC · LOCAL</span>
            <span className="sr-only">
              Synthetic environment — synthetic identities and data only.
            </span>
          </p>
        )}
        {failed && <LogoutFailed />}
        {/* Non-modal: the modal variant injects an un-nonced scroll-lock <style> (CSP). */}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger
            aria-label={`Account menu for ${displayName ?? "current user"}`}
            className="flex h-10 items-center gap-2.5 rounded-full border border-line bg-surface py-0 pl-1 pr-2.5 text-body-sm font-medium text-ink hover:bg-surface-muted"
          >
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-full bg-brand-soft text-caption font-bold text-brand-strong"
            >
              {initials(displayName)}
            </span>
            <span className="max-md:hidden">{displayName ?? "My account"}</span>
            <ChevronDown aria-hidden="true" className="size-3.5 text-ink-muted" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <div className="px-2.5 pb-2 pt-1.5">
              <p className="m-0 text-body-sm font-semibold">{displayName ?? "Signed in"}</p>
              <p className="m-0 text-caption text-ink-muted">Signed in to CallBackSurvey</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/me">
                <UserRound aria-hidden="true" />
                My access
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={busy}
              onSelect={(e) => {
                e.preventDefault();
                void logout();
              }}
              className="text-danger data-[highlighted]:bg-danger-soft"
            >
              <LogOut aria-hidden="true" />
              {busy ? "Signing out…" : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
