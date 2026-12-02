import { CalendarCheck2, CalendarX2, CircleCheck, CircleSlash } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";
import { BarberStripe } from "@/features/booking/components/barber-stripe";
import { BookingSummary } from "@/features/booking/components/booking-summary";
import { CancelBookingButton } from "@/features/booking/components/cancel-booking-button";
import { PrivateLinkCard } from "@/features/booking/components/private-link-card";
import { cancelTokenSchema } from "@/features/booking/schemas";
import { fetchBookingByToken } from "@/features/booking/service";
import type { BookingDetails } from "@/features/booking/types";
import { publicEnv } from "@/lib/env";
import { formatInTimeZone, formatLongDate, formatTime } from "@/lib/format";
import { createPublicClient } from "@/lib/supabase/public";

// Página privada: nunca indexar ni cachear.
export const metadata: Metadata = {
  title: "Mi cita",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

const statusView: Record<
  BookingDetails["status"],
  { icon: typeof CircleCheck; title: string; tone: string }
> = {
  confirmed: { icon: CalendarCheck2, title: "Tu cita está confirmada", tone: "text-primary" },
  pending: { icon: CalendarCheck2, title: "Tu cita está pendiente de confirmación", tone: "text-primary" },
  completed: { icon: CircleCheck, title: "Esta cita ya fue atendida", tone: "text-status-completed" },
  cancelled: { icon: CalendarX2, title: "Esta cita fue cancelada", tone: "text-muted-foreground" },
  no_show: { icon: CircleSlash, title: "Esta cita se marcó como no asistida", tone: "text-muted-foreground" },
};

export default async function AppointmentPage({
  params,
  searchParams,
}: PageProps<"/reservar/[slug]/cita/[token]">) {
  const { slug, token } = await params;
  const isNew = (await searchParams).nueva === "1";

  if (!cancelTokenSchema.safeParse(token).success) notFound();
  const booking = await fetchBookingByToken(createPublicClient(), token);
  // El token debe pertenecer a esta barbería (evita mezclar enlaces).
  if (!booking || booking.barbershop.slug !== slug) notFound();

  const shop = booking.barbershop;
  const view = statusView[booking.status];
  const Icon = view.icon;
  const url = `${publicEnv().NEXT_PUBLIC_SITE_URL}${routes.booking(slug)}/cita/${token}`;
  const isActive = booking.status === "confirmed" || booking.status === "pending";
  const deadline = `${formatLongDate(booking.cancellation_deadline, shop.timezone)}, ${formatTime(booking.cancellation_deadline, shop.timezone)}`;

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pt-8 pb-12 sm:px-6">
      <div className="flex flex-col gap-3">
        <p className="font-heading text-lg text-muted-foreground">{shop.name}</p>
        <div className="flex items-start gap-3">
          <Icon className={`mt-1 size-7 shrink-0 ${view.tone}`} aria-hidden />
          <h1 className="font-heading text-3xl leading-tight font-semibold tracking-tight text-balance">
            {isNew && isActive ? "¡Listo! Tu cita quedó reservada" : view.title}
          </h1>
        </div>
        {isNew && isActive && (
          <p className="text-muted-foreground">
            Te esperamos el{" "}
            <span className="text-foreground">
              {formatInTimeZone(booking.starts_at, "EEEE d 'de' MMMM", shop.timezone)}
            </span>{" "}
            a las <span className="text-foreground">{formatTime(booking.starts_at, shop.timezone)}</span>
          </p>
        )}
      </div>

      <BarberStripe />

      <BookingSummary
        barbershopName={shop.name}
        serviceName={booking.service_name}
        price={booking.price}
        durationMin={booking.duration_min}
        startsAt={booking.starts_at}
        endsAt={booking.ends_at}
        timeZone={shop.timezone}
        currency={shop.currency}
        customerName={booking.customer_name}
        staffName={booking.staff_name}
        code={booking.code}
      />

      {isActive && (
        <PrivateLinkCard
          url={url}
          shareText={`Mi cita en ${shop.name}: ${formatLongDate(booking.starts_at, shop.timezone)} a las ${formatTime(booking.starts_at, shop.timezone)}.`}
        />
      )}

      {isActive && booking.can_cancel && (
        <CancelBookingButton
          token={token}
          deadlineText={`Puedes cancelar en línea hasta el ${deadline}.`}
        />
      )}

      {isActive && !booking.can_cancel && (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          {shop.allow_customer_cancellation
            ? "Ya pasó el plazo para cancelar en línea. Si no puedes asistir, avísale directamente a la barbería."
            : "Para cancelar o cambiar esta cita, comunícate directamente con la barbería."}
        </p>
      )}

      <Button variant="ghost" asChild className="self-center">
        <Link href={routes.booking(slug)}>Reservar otra cita</Link>
      </Button>
    </main>
  );
}
