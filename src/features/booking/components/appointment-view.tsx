"use client";

import { CalendarCheck2, CalendarX2, CircleCheck, CircleSlash, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { appointmentUrl } from "@/config/links";
import { routes } from "@/config/site";
import { formatInTimeZone, formatLongDate, formatTime } from "@/lib/format";

import { getBookingByTokenAction } from "../actions";
import { cancelTokenSchema } from "../schemas";
import type { BookingDetails } from "../types";
import { BarberStripe } from "./barber-stripe";
import { BookingSummary } from "./booking-summary";
import { CancelBookingButton } from "./cancel-booking-button";
import { PrivateLinkCard } from "./private-link-card";

const statusView: Record<BookingDetails["status"], { icon: typeof CircleCheck; title: string; tone: string }> = {
  confirmed: { icon: CalendarCheck2, title: "Tu cita está confirmada", tone: "text-primary" },
  pending: { icon: CalendarCheck2, title: "Tu cita está pendiente de confirmación", tone: "text-primary" },
  completed: { icon: CircleCheck, title: "Esta cita ya fue atendida", tone: "text-status-completed" },
  cancelled: { icon: CalendarX2, title: "Esta cita fue cancelada", tone: "text-muted-foreground" },
  no_show: { icon: CircleSlash, title: "Esta cita se marcó como no asistida", tone: "text-muted-foreground" },
};

// El token vive en location.hash: se lee solo en el navegador.
function subscribeHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}
const readHash = () => decodeURIComponent(window.location.hash.slice(1));
const serverHash = () => null;

type Props = { slug: string; shopName: string; siteUrl: string; isNew: boolean };
type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "not_found" } | { status: "ready"; booking: BookingDetails };

/** "Mi cita": confirmación, enlace privado y cancelación. */
export function AppointmentView({ slug, shopName, siteUrl, isNew }: Props) {
  const token = useSyncExternalStore(subscribeHash, readHash, serverHash);
  const [result, setResult] = useState<{ token: string; reload: number; booking: BookingDetails | "error" | null } | null>(null);
  const [reload, setReload] = useState(0);
  const validToken = token !== null && cancelTokenSchema.safeParse(token).success;

  useEffect(() => {
    if (!validToken || token === null) return;
    let active = true;
    getBookingByTokenAction({ token }).then(
      (booking) => {
        if (active) setResult({ token, reload, booking });
      },
      () => {
        if (active) setResult({ token, reload, booking: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [token, validToken, reload]);

  // Estado derivado: nada de setState síncrono dentro de efectos.
  const state: State =
    token === null
      ? { status: "loading" }
      : !validToken
        ? { status: "not_found" }
        : !result || result.token !== token
          ? { status: "loading" }
          : result.booking === "error"
            ? { status: "error" }
            : result.booking && result.booking.barbershop.slug === slug
            ? { status: "ready", booking: result.booking }
            : { status: "not_found" };

  if (state.status === "loading") {
    return (
      <main className="flex flex-1 items-center justify-center px-6 py-16" aria-busy="true">
        <Loader2 className="size-6 animate-spin text-primary" aria-label="Cargando tu cita" />
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div role="alert" className="flex max-w-sm flex-col items-center gap-4 text-center">
          <h1 className="font-heading text-2xl font-semibold">No pudimos consultar tu cita</h1>
          <p className="text-muted-foreground">Tu reserva no cambió. Revisa tu conexión e inténtalo de nuevo.</p>
          <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
            Reintentar
          </Button>
        </div>
      </main>
    );
  }

  if (state.status === "not_found" || !token) {
    return (
      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="flex max-w-sm flex-col items-center gap-4 text-center">
          <CalendarX2 className="size-8 text-primary" aria-hidden />
          <h1 className="font-heading text-2xl font-semibold">No encontramos esta cita</h1>
          <p className="text-muted-foreground">
            Revisa que el enlace esté completo, incluida la parte después del símbolo #.
          </p>
          <Button variant="outline" asChild>
            <Link href={routes.booking(slug)}>Reservar en {shopName}</Link>
          </Button>
        </div>
      </main>
    );
  }

  const booking = state.booking;
  const shop = booking.barbershop;
  const view = statusView[booking.status];
  const Icon = view.icon;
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
          url={appointmentUrl(siteUrl, slug, token)}
          shareText={`Mi cita en ${shop.name}: ${formatLongDate(booking.starts_at, shop.timezone)} a las ${formatTime(booking.starts_at, shop.timezone)}.`}
        />
      )}

      {isActive && booking.can_cancel && (
        <CancelBookingButton
          token={token}
          deadlineText={`Puedes cancelar en línea hasta el ${deadline}.`}
          onCancelled={() => setReload((n) => n + 1)}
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
