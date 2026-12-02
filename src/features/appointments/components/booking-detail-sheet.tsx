"use client";

import { CalendarClock, KeyRound, Loader2, Mail, MessageCircle, Phone } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/features/admin/components/status-badge";
import { availableTransitions, statusLabels, type BookingStatus } from "@/features/admin/status";
import { callAction } from "@/lib/call-action";
import { todayYmd, utcToZoned } from "@/lib/dates";
import { formatCurrency, formatDuration, formatInTimeZone, formatLongDate, formatTime } from "@/lib/format";
import { formatPhone, whatsappLink } from "@/lib/phone";

import {
  changeBookingStatusAction,
  regenerateLinkAction,
  rescheduleBookingAction,
  updateInternalNotesAction,
} from "../actions";
import type { AdminBooking } from "../queries";
import type { ServiceOption } from "./new-booking-dialog";
import { PrivateLinkResult } from "./private-link-result";
import { SlotPicker } from "./slot-picker";

export type BookingEvent = {
  id: number;
  event_type: string;
  actor: "customer" | "staff" | "system";
  data: unknown;
  created_at: string;
};

type Props = {
  booking: AdminBooking;
  events: BookingEvent[];
  services: ServiceOption[];
  timeZone: string;
  currency: string;
  shopName: string;
};

const actionLabels: Partial<Record<BookingStatus, string>> = {
  confirmed: "Confirmar",
  completed: "Marcar atendida",
  no_show: "No asistió",
  cancelled: "Cancelar cita",
};

const sourceLabels = { online: "Página de reservas", manual: "Creada en el panel", whatsapp: "WhatsApp" } as const;
const actorLabels = { customer: "el cliente", staff: "la barbería", system: "el sistema" } as const;

function describeEvent(e: BookingEvent, timeZone: string) {
  const data = (e.data ?? {}) as Record<string, unknown>;
  switch (e.event_type) {
    case "created":
      return `Reserva creada por ${actorLabels[e.actor]}`;
    case "cancelled":
      return `Cancelada por ${actorLabels[e.actor]}${data.reason ? `: “${data.reason}”` : ""}`;
    case "rescheduled": {
      const to = (data.to as { starts_at?: string } | undefined)?.starts_at;
      return to ? `Reprogramada para el ${formatLongDate(to, timeZone)}, ${formatTime(to, timeZone)}` : "Reprogramada";
    }
    case "status_changed": {
      const to = data.to as BookingStatus | undefined;
      return `${to ? `Estado: ${statusLabels[to]}` : "Cambio de estado"}${data.reason ? ` · “${data.reason}”` : ""}`;
    }
    case "link_regenerated":
      return "Se generó un enlace privado nuevo para el cliente";
    default:
      return e.event_type;
  }
}

/** Ficha de la reserva: datos, contacto, acciones, notas e historial. */
export function BookingDetailSheet({ booking, events, services, timeZone, currency, shopName }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [notes, setNotes] = useState(booking.internal_notes ?? "");
  const [rescheduling, setRescheduling] = useState(false);
  const local = utcToZoned(booking.starts_at, timeZone);
  const [resForm, setResForm] = useState({ serviceId: booking.service_id, date: local.ymd, time: local.hhmm });
  const [resOutside, setResOutside] = useState(false);
  const [resError, setResError] = useState<string | null>(null);
  const [newLink, setNewLink] = useState<string | null>(null);
  const [confirmRelink, setConfirmRelink] = useState(false);

  // Se evalúa al abrir la ficha (se vuelve a montar tras cada cambio).
  const [started] = useState(() => new Date(booking.starts_at).getTime() <= Date.now());
  const transitions = availableTransitions(booking.status, started);
  const isActive = booking.status === "pending" || booking.status === "confirmed";
  const phone = booking.customer.phone_e164;

  function close() {
    const params = new URLSearchParams(searchParams);
    params.delete("reserva");
    router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
  }

  function run(key: string, fn: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    setPendingAction(key);
    startTransition(async () => {
      const result = await callAction(fn());
      setPendingAction(null);
      if (!result.ok) {
        toast.error(result.error ?? "No se pudo completar la acción.");
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  function changeStatus(status: Exclude<BookingStatus, "pending">, reason?: string) {
    run(
      status,
      () => changeBookingStatusAction({ bookingId: booking.id, status, reason }),
      `Cita marcada como ${statusLabels[status].toLowerCase()}`,
    );
  }

  function saveNotes() {
    run("notes", () => updateInternalNotesAction({ bookingId: booking.id, notes }), "Nota guardada");
  }

  function reschedule(e: React.FormEvent) {
    e.preventDefault();
    setResError(null);
    if (!resForm.time) {
      setResError("Elige la nueva hora.");
      return;
    }
    setPendingAction("reschedule");
    startTransition(async () => {
      const result = await callAction(rescheduleBookingAction({ bookingId: booking.id, ...resForm, allowOutsideHours: resOutside }));
      setPendingAction(null);
      if (!result.ok) {
        setResError(result.error);
        return;
      }
      toast.success("Cita reprogramada");
      setRescheduling(false);
      router.refresh();
    });
  }

  function regenerate() {
    setConfirmRelink(false);
    setPendingAction("relink");
    startTransition(async () => {
      const result = await callAction(regenerateLinkAction({ bookingId: booking.id }));
      setPendingAction(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setNewLink(result.data.privateLink);
      router.refresh();
    });
  }

  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent
        className="w-full gap-0 overflow-y-auto sm:max-w-md"
        // El foco va al panel, no a un campo: en el celular no se abre el teclado.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <SheetHeader className="gap-2 border-b pb-4">
          <div className="flex items-center gap-2">
            <StatusBadge status={booking.status} />
            <span className="font-mono text-xs text-muted-foreground">{booking.code}</span>
          </div>
          <SheetTitle className="font-heading text-2xl">{booking.customer_name}</SheetTitle>
          <SheetDescription className="first-letter:uppercase">
            {formatLongDate(booking.starts_at, timeZone)} · {formatTime(booking.starts_at, timeZone)} –{" "}
            {formatTime(booking.ends_at, timeZone)}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-6 p-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {booking.customer.full_name !== booking.customer_name && (
              <>
                <dt className="text-muted-foreground">Ficha del cliente</dt>
                <dd>{booking.customer.full_name}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Servicio</dt>
            <dd>{booking.service_name}</dd>
            <dt className="text-muted-foreground">Duración</dt>
            <dd>{formatDuration(booking.duration_min)}</dd>
            <dt className="text-muted-foreground">Precio</dt>
            <dd className="tabular-nums">{formatCurrency(booking.price, currency)}</dd>
            {booking.staff && (
              <>
                <dt className="text-muted-foreground">Barbero</dt>
                <dd>{booking.staff.display_name}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Origen</dt>
            <dd>{sourceLabels[booking.source]}</dd>
          </dl>

          <section aria-labelledby="contact-heading" className="flex flex-col gap-2">
            <h3 id="contact-heading" className="text-sm font-medium">Contacto</h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href={`tel:${phone}`}>
                  <Phone aria-hidden />
                  {formatPhone(phone)}
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={whatsappLink(phone)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle aria-hidden />
                  WhatsApp
                </a>
              </Button>
              {booking.customer.email && (
                <Button variant="outline" size="sm" asChild>
                  <a href={`mailto:${booking.customer.email}`}>
                    <Mail aria-hidden />
                    Correo
                  </a>
                </Button>
              )}
            </div>
            {booking.customer_notes && (
              <p className="rounded-lg bg-muted/50 p-3 text-sm">
                <span className="text-muted-foreground">Nota del cliente: </span>
                {booking.customer_notes}
              </p>
            )}
          </section>

          {transitions.length > 0 && (
            <section aria-labelledby="actions-heading" className="flex flex-col gap-2">
              <h3 id="actions-heading" className="text-sm font-medium">Acciones</h3>
              <div className="flex flex-wrap gap-2">
                {transitions
                  .filter((s): s is Exclude<BookingStatus, "pending"> => s !== "pending")
                  .map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant={s === "cancelled" ? "destructive" : s === "completed" ? "default" : "outline"}
                      disabled={isPending}
                      onClick={() => (s === "cancelled" ? setConfirmCancel(true) : changeStatus(s))}
                    >
                      {pendingAction === s && <Loader2 className="animate-spin" aria-hidden />}
                      {actionLabels[s]}
                    </Button>
                  ))}
                {isActive && (
                  <Button size="sm" variant="outline" disabled={isPending} onClick={() => setRescheduling((v) => !v)}>
                    <CalendarClock aria-hidden />
                    Reprogramar
                  </Button>
                )}
              </div>
              {isActive && !started && (
                <p className="text-xs text-muted-foreground">
                  “Atendida” y “No asistió” se habilitan cuando llegue la hora de la cita.
                </p>
              )}
            </section>
          )}

          {rescheduling && (
            <form onSubmit={reschedule} className="flex flex-col gap-4 rounded-lg border p-4">
              <h3 className="text-sm font-medium">Nueva fecha y hora</h3>
              <Field>
                <FieldLabel htmlFor="rs-service">Servicio</FieldLabel>
                <Select
                  value={resForm.serviceId}
                  onValueChange={(v) => setResForm((f) => ({ ...f, serviceId: v, time: "" }))}
                >
                  <SelectTrigger id="rs-service" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {services
                      .filter((s) => s.is_active || s.id === booking.service_id)
                      .map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} · {formatDuration(s.duration_min)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </Field>
              <SlotPicker
                serviceId={resForm.serviceId}
                date={resForm.date}
                time={resForm.time}
                allowOutsideHours={resOutside}
                timeZone={timeZone}
                minDate={todayYmd(timeZone)}
                currentTime={resForm.date === local.ymd && resForm.serviceId === booking.service_id ? local.hhmm : undefined}
                onDateChange={(v) => setResForm((f) => ({ ...f, date: v, time: "" }))}
                onTimeChange={(v) => setResForm((f) => ({ ...f, time: v }))}
                onAllowOutsideHoursChange={setResOutside}
              />
              {resError && (
                <p role="alert" className="text-sm text-destructive">
                  {resError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setRescheduling(false)}>
                  Cerrar
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {pendingAction === "reschedule" && <Loader2 className="animate-spin" aria-hidden />}
                  Guardar cambio
                </Button>
              </div>
            </form>
          )}

          <section aria-labelledby="notes-heading" className="flex flex-col gap-2">
            <h3 id="notes-heading" className="text-sm font-medium">Nota interna</h3>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Solo la ve el equipo de la barbería."
              aria-label="Nota interna"
            />
            <Button
              size="sm"
              variant="outline"
              className="self-end"
              disabled={isPending || notes === (booking.internal_notes ?? "")}
              onClick={saveNotes}
            >
              {pendingAction === "notes" && <Loader2 className="animate-spin" aria-hidden />}
              Guardar nota
            </Button>
          </section>

          {isActive && (
            <section aria-labelledby="link-heading" className="flex flex-col gap-2">
              <h3 id="link-heading" className="text-sm font-medium">Enlace privado del cliente</h3>
              {newLink ? (
                <PrivateLinkResult
                  link={newLink}
                  phone={phone}
                  message={`Hola ${booking.customer_name.split(" ")[0]}, este es el enlace de tu cita en ${shopName}:`}
                />
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Por seguridad el enlace no se guarda. Si el cliente lo perdió, genera uno nuevo: el anterior dejará
                    de funcionar.
                  </p>
                  <Button size="sm" variant="outline" className="self-start" disabled={isPending} onClick={() => setConfirmRelink(true)}>
                    {pendingAction === "relink" ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
                    Generar enlace nuevo
                  </Button>
                </>
              )}
            </section>
          )}

          <Separator />

          <section aria-labelledby="history-heading" className="flex flex-col gap-3">
            <h3 id="history-heading" className="text-sm font-medium">Historial</h3>
            <ol className="flex flex-col gap-3 border-l pl-4">
              {events.map((e) => (
                <li key={e.id} className="relative text-sm">
                  <span className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-border" aria-hidden />
                  <p>{describeEvent(e, timeZone)}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatInTimeZone(e.created_at, "d MMM yyyy", timeZone)}, {formatTime(e.created_at, timeZone)}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Cancelar la cita de {booking.customer_name}?</AlertDialogTitle>
              <AlertDialogDescription>
                El horario quedará libre para otros clientes. Esta acción no se puede deshacer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Motivo (opcional)"
              aria-label="Motivo de la cancelación"
            />
            <AlertDialogFooter>
              <AlertDialogCancel>Volver</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                onClick={() => changeStatus("cancelled", cancelReason || undefined)}
              >
                Cancelar cita
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={confirmRelink} onOpenChange={setConfirmRelink}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Generar un enlace nuevo?</AlertDialogTitle>
              <AlertDialogDescription>
                El enlace que tiene el cliente dejará de funcionar. Tendrás que enviarle el nuevo.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Volver</AlertDialogCancel>
              <AlertDialogAction onClick={regenerate}>Generar enlace</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
