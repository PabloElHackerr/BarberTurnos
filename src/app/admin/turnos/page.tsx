import Link from "next/link";

import { HydratedFieldset } from "@/components/hydrated-fieldset";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/features/admin/components/page-header";
import { BookingDetailSheet } from "@/features/appointments/components/booking-detail-sheet";
import { BookingFilters } from "@/features/appointments/components/booking-filters";
import { BookingsList } from "@/features/appointments/components/bookings-list";
import { NewBookingDialog } from "@/features/appointments/components/new-booking-dialog";
import { getBooking, listActiveServices, listBookings, PAGE_SIZE } from "@/features/appointments/queries";
import { bookingFiltersSchema } from "@/features/appointments/schemas";
import { requireAdminContext } from "@/features/auth/session";
import { todayYmd } from "@/lib/dates";

export const metadata = { title: "Turnos" };

export default async function BookingsPage({ searchParams }: PageProps<"/admin/turnos">) {
  const ctx = await requireAdminContext();
  const raw = await searchParams;
  const filters = bookingFiltersSchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));

  const [list, services, detail] = await Promise.all([
    listBookings(ctx, { q: filters.q, status: filters.estado, from: filters.desde, to: filters.hasta, page: filters.pagina }),
    listActiveServices(ctx),
    filters.reserva ? getBooking(ctx, filters.reserva) : Promise.resolve(null),
  ]);

  const base = new URLSearchParams();
  if (filters.q) base.set("q", filters.q);
  if (filters.estado) base.set("estado", filters.estado);
  if (filters.desde) base.set("desde", filters.desde);
  if (filters.hasta) base.set("hasta", filters.hasta);
  if (filters.pagina) base.set("pagina", String(filters.pagina));
  const withParam = (key: string, value: string) => {
    const p = new URLSearchParams(base);
    p.set(key, value);
    return `/admin/turnos?${p}`;
  };

  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Turnos"
        description={`${list.total} ${list.total === 1 ? "reserva" : "reservas"}`}
        actions={
          <NewBookingDialog
            services={services}
            timeZone={ctx.shop.timezone}
            currency={ctx.shop.currency}
            today={todayYmd(ctx.shop.timezone)}
            shopName={ctx.shop.name}
            defaultOpen={filters.nueva === "1"}
          />
        }
      />

      <HydratedFieldset>
        <BookingFilters initial={{ q: filters.q, estado: filters.estado, desde: filters.desde, hasta: filters.hasta }} />
      </HydratedFieldset>

      <BookingsList
        bookings={list.items}
        timeZone={ctx.shop.timezone}
        currency={ctx.shop.currency}
        hrefFor={(id) => withParam("reserva", id)}
      />

      {pages > 1 && (
        <nav aria-label="Paginación" className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Página {list.page} de {pages}
          </span>
          <div className="flex gap-2">
            {list.page > 1 && (
              <Button variant="outline" size="sm" asChild>
                <Link href={withParam("pagina", String(list.page - 1))}>Anterior</Link>
              </Button>
            )}
            {list.page < pages && (
              <Button variant="outline" size="sm" asChild>
                <Link href={withParam("pagina", String(list.page + 1))}>Siguiente</Link>
              </Button>
            )}
          </div>
        </nav>
      )}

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
