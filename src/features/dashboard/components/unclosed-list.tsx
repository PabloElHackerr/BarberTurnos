"use client";

import { Check, UserX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { changeBookingStatusAction } from "@/features/appointments/actions";
import type { AdminBooking } from "@/features/appointments/queries";
import { callAction } from "@/lib/call-action";
import { formatInTimeZone, formatTime } from "@/lib/format";

/** Citas que ya terminaron y siguen abiertas: hasta cerrarlas no cuentan en los ingresos. */
export function UnclosedList({ bookings, total, timeZone }: { bookings: AdminBooking[]; total: number; timeZone: string }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function close(booking: AdminBooking, status: "completed" | "no_show") {
    setPendingId(booking.id);
    startTransition(async () => {
      const result = await callAction(changeBookingStatusAction({ bookingId: booking.id, status }));
      setPendingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(status === "completed" ? "Cita marcada como atendida" : "Cita marcada como no asistió");
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="unclosed-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="unclosed-heading" className="font-medium">
          Citas por cerrar ({total})
        </h2>
        <Link href="/admin/turnos?estado=unclosed" className="text-sm text-primary hover:underline">
          Ver todas
        </Link>
      </div>
      <ul className="divide-y rounded-xl border border-primary/40 bg-card/50">
        {bookings.map((b) => (
          <li key={b.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
            <Link href={`/admin/turnos?reserva=${b.id}`} className="flex min-w-0 flex-1 flex-col hover:underline">
              <span className="truncate text-sm font-medium">{b.customer.full_name}</span>
              <span className="truncate text-xs text-muted-foreground first-letter:uppercase">
                {formatInTimeZone(b.starts_at, "EEE d MMM", timeZone)}, {formatTime(b.starts_at, timeZone)}, {b.service_name}
              </span>
            </Link>
            <div className="flex gap-2">
              <Button size="sm" className="h-9 flex-1" disabled={isPending && pendingId === b.id} onClick={() => close(b, "completed")}>
                <Check aria-hidden />
                Atendida
              </Button>
              <Button size="sm" variant="outline" className="h-9 flex-1" disabled={isPending && pendingId === b.id} onClick={() => close(b, "no_show")}>
                <UserX aria-hidden />
                No asistió
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
