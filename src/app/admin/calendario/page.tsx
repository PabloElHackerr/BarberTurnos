import { PageHeader } from "@/features/admin/components/page-header";
import { BookingDetailSheet } from "@/features/appointments/components/booking-detail-sheet";
import { getBooking, listActiveServices } from "@/features/appointments/queries";
import { requireAdminContext } from "@/features/auth/session";
import { CalendarView, type BusinessHour } from "@/features/calendar/components/calendar-view";
import { getWeeklyHours } from "@/features/schedule/queries";

export const metadata = { title: "Calendario" };

function hourBound(times: string[], fallback: string, pick: "min" | "max") {
  if (times.length === 0) return fallback;
  const minutes = times.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)));
  const value = pick === "min" ? Math.max(0, Math.min(...minutes) - 60) : Math.min(24 * 60, Math.max(...minutes) + 60);
  const h = Math.floor((pick === "min" ? value : value + 59) / 60);
  return `${String(Math.min(h, 24)).padStart(2, "0")}:00:00`;
}

export default async function CalendarPage({ searchParams }: PageProps<"/admin/calendario">) {
  const ctx = await requireAdminContext();
  const { reserva } = await searchParams;
  const bookingId = typeof reserva === "string" && /^[0-9a-f-]{36}$/i.test(reserva) ? reserva : null;

  const [hours, services, detail] = await Promise.all([
    getWeeklyHours(ctx),
    listActiveServices(ctx),
    bookingId ? getBooking(ctx, bookingId) : Promise.resolve(null),
  ]);

  const businessHours: BusinessHour[] = hours.map((h) => ({
    daysOfWeek: [h.weekday],
    startTime: h.start_time,
    endTime: h.end_time,
  }));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Calendario" description="Toca un espacio libre para crear una reserva o una cita para ver su detalle." />
      <CalendarView
        barbershopId={ctx.shop.id}
        timeZone={ctx.shop.timezone}
        currency={ctx.shop.currency}
        shopName={ctx.shop.name}
        services={services}
        businessHours={businessHours}
        slotMinTime={hourBound(hours.map((h) => h.start_time), "07:00:00", "min")}
        slotMaxTime={hourBound(hours.map((h) => h.end_time), "21:00:00", "max")}
      />
      {detail && (
        <BookingDetailSheet
          key={`${detail.booking.id}-${detail.booking.status}-${detail.booking.starts_at}`}
          booking={detail.booking}
          events={detail.events}
          services={services}
          timeZone={ctx.shop.timezone}
          currency={ctx.shop.currency}
          shopName={ctx.shop.name}
        />
      )}
    </div>
  );
}
