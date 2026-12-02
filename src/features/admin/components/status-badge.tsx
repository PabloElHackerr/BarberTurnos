import { cn } from "@/lib/utils";

import { statusLabels, statusStyles, type BookingStatus } from "../status";

export function StatusBadge({ status, className }: { status: BookingStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap",
        statusStyles[status].badge,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", statusStyles[status].dot)} aria-hidden />
      {statusLabels[status]}
    </span>
  );
}
