import { Skeleton } from "@/components/ui/feedback";

export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-5">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-6 w-64" />
      <div className="flex flex-col gap-3 rounded-[12px] border border-line bg-surface p-5">
        <Skeleton className="w-11/12" />
        <Skeleton className="w-9/12" />
        <Skeleton className="w-10/12" />
        <Skeleton className="w-7/12" />
      </div>
    </div>
  );
}
