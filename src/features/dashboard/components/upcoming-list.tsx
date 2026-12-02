import Link from "next/link";

import { StatusBadge } from "@/features/admin/components/status-badge";
import type { AdminBooking } from "@/features/appointments/queries";
import { formatInTimeZone, formatTime } from "@/lib/format";
import { todayYmd, utcToZoned } from "@/lib/dates";

/** Próximas citas agrupadas por día. */
export function UpcomingList({ bookings, timeZone }: { bookings: AdminBooking[]; timeZone: string }) {
  if (bookings.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        No hay citas próximas. Comparte tu enlace de reservas para empezar a recibirlas.
      </p>
    );
  }

  const today = todayYmd(timeZone);
  return (
    <ul className="divide-y rounded-xl border bg-card/50">
      {bookings.map((b) => {
        const day = utcToZoned(b.starts_at, timeZone).ymd;
        const dayLabel = day === today ? "Hoy" : formatInTimeZone(b.starts_at, "EEE d MMM", timeZone);
        return (
          <li key={b.id}>
            <Link
              href={`/admin/turnos?reserva=${b.id}`}
              className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-accent/50"
            >
              <span className="flex w-20 shrink-0 flex-col">
                <span className="text-sm font-medium tabular-nums">{formatTime(b.starts_at, timeZone)}</span>
                <span className="text-xs text-muted-foreground first-letter:uppercase">{dayLabel}</span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{b.customer.full_name}</span>
                <span className="truncate text-xs text-muted-foreground">{b.service_name}</span>
              </span>
              <StatusBadge status={b.status} className="hidden sm:inline-flex" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
