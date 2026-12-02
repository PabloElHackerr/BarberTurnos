import Link from "next/link";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/features/admin/components/page-header";
import { listBookings, listUpcomingBookings } from "@/features/appointments/queries";
import { requireAdminContext } from "@/features/auth/session";
import { LoadChart } from "@/features/dashboard/components/load-chart";
import { StatsGrid } from "@/features/dashboard/components/stats-grid";
import { UnclosedList } from "@/features/dashboard/components/unclosed-list";
import { UpcomingList } from "@/features/dashboard/components/upcoming-list";
import { getDashboardStats, getNextDaysLoad } from "@/features/dashboard/queries";
import { formatInTimeZone } from "@/lib/format";

export const metadata = { title: "Inicio" };

export default async function DashboardPage() {
  const ctx = await requireAdminContext();
  const [stats, upcoming, load, unclosed] = await Promise.all([
    getDashboardStats(ctx),
    listUpcomingBookings(ctx, 8),
    getNextDaysLoad(ctx, 14),
    listBookings(ctx, { status: "unclosed" }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Inicio"
        description={formatInTimeZone(new Date(), "EEEE d 'de' MMMM", ctx.shop.timezone).replace(/^./, (c) => c.toUpperCase())}
        actions={
          <Button asChild>
            <Link href="/admin/turnos?nueva=1">Nueva reserva</Link>
          </Button>
        }
      />

      {unclosed.total > 0 && (
        <UnclosedList bookings={unclosed.items.slice(0, 5)} total={unclosed.total} timeZone={ctx.shop.timezone} />
      )}

      <StatsGrid stats={stats} currency={ctx.shop.currency} />

      <div className="grid gap-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="upcoming-heading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 id="upcoming-heading" className="font-medium">Próximas citas</h2>
            <Link href="/admin/turnos?estado=active" className="text-sm text-primary hover:underline">
              Ver todas
            </Link>
          </div>
          <UpcomingList bookings={upcoming} timeZone={ctx.shop.timezone} />
        </section>

        <section aria-labelledby="load-heading" className="flex flex-col gap-3">
          <h2 id="load-heading" className="font-medium">Citas en los próximos 14 días</h2>
          <div className="rounded-xl border bg-card/50 p-4">
            <LoadChart data={load} />
          </div>
        </section>
      </div>
    </div>
  );
}
