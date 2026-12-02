import Link from "next/link";

import { StatusBadge } from "@/features/admin/components/status-badge";
import { formatCurrency, formatInTimeZone, formatTime } from "@/lib/format";
import { formatPhone } from "@/lib/phone";

import type { AdminBooking } from "../queries";

type Props = { bookings: AdminBooking[]; timeZone: string; currency: string; hrefFor: (id: string) => string };

/** Tabla en escritorio, lista compacta en celular. */
export function BookingsList({ bookings, timeZone, currency, hrefFor }: Props) {
  if (bookings.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
        No hay reservas con estos filtros.
      </p>
    );
  }

  return (
    <>
      <ul className="divide-y rounded-xl border bg-card/50 md:hidden">
        {bookings.map((b) => (
          <li key={b.id}>
            <Link href={hrefFor(b.id)} scroll={false} className="flex flex-col gap-1 px-4 py-3 hover:bg-accent/50">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{b.customer.full_name}</span>
                <StatusBadge status={b.status} />
              </span>
              <span className="text-sm text-muted-foreground first-letter:uppercase">
                {formatInTimeZone(b.starts_at, "EEE d MMM", timeZone)} · {formatTime(b.starts_at, timeZone)} · {b.service_name}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-hidden rounded-xl border bg-card/50 md:block">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">Fecha y hora</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Cliente</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Servicio</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Precio</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {bookings.map((b) => (
              <tr key={b.id} className="group relative hover:bg-accent/50">
                <td className="px-4 py-3 whitespace-nowrap">
                  <Link href={hrefFor(b.id)} scroll={false} className="after:absolute after:inset-0 focus-visible:outline-none">
                    <span className="first-letter:uppercase">{formatInTimeZone(b.starts_at, "EEE d MMM", timeZone)}</span>
                    <span className="ml-2 text-muted-foreground tabular-nums">{formatTime(b.starts_at, timeZone)}</span>
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <span className="block font-medium">{b.customer.full_name}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">{formatPhone(b.customer.phone_e164)}</span>
                </td>
                <td className="px-4 py-3">{b.service_name}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(b.price, currency)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={b.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
