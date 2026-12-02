"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";

import { appointmentPath } from "@/config/links";

import {
  createBookingAction,
  getAvailableDatesAction,
  getAvailableSlotsAction,
  requestBookingTicketAction,
} from "../actions";
import { bookingError, bookingErrorMessages } from "../errors";
import type { CustomerDetails } from "../schemas";
import type { ActionResult, AvailableSlot, BookingErrorCode, PublicBarbershop, PublicService } from "../types";
import { monthRange, todayInTimeZone } from "../utils";

export type BookingStep = "service" | "datetime" | "details" | "review";

export const bookingSteps: { id: BookingStep; title: string }[] = [
  { id: "service", title: "Elige el servicio" },
  { id: "datetime", title: "Elige fecha y hora" },
  { id: "details", title: "Tus datos" },
  { id: "review", title: "Revisa y confirma" },
];

/** Errores que significan "ese horario ya no sirve, elige otro". */
const slotLostCodes = new Set<BookingErrorCode>(["slot_unavailable", "too_soon", "outside_booking_window"]);
const detailsErrorCodes = new Set<BookingErrorCode>(["invalid_phone", "invalid_customer_name", "invalid_email"]);

/** La verificación ya no sirve: hay que volver a "Tus datos" para obtener otra. */
const ticketErrorCodes = new Set<BookingErrorCode>(["ticket_invalid", "ticket_expired", "ticket_used"]);

/** Sin conexión (o con el servidor caído) una Server Action lanza: se convierte en un error con mensaje. */
async function safely<T>(request: Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await request;
  } catch {
    return bookingError("unexpected_error");
  }
}

type Loadable<T> = { status: "idle" | "loading" | "ready" | "error"; data: T; error?: string };

/**
 * Estado y acciones del flujo de reserva. Todas las consultas van a Supabase;
 * nada se simula. Las respuestas que llegan tarde (de una selección anterior)
 * se descartan con un contador por recurso.
 */
export function useBookingFlow(shop: PublicBarbershop, consentVersion: string) {
  const router = useRouter();
  const [step, setStep] = useState<BookingStep>("service");
  const [service, setService] = useState<PublicService | null>(null);
  const [month, setMonth] = useState<Date>(() => todayInTimeZone(shop.timezone));
  const [dates, setDates] = useState<Loadable<string[]>>({ status: "idle", data: [] });
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Loadable<AvailableSlot[]>>({ status: "idle", data: [] });
  const [slot, setSlot] = useState<AvailableSlot | null>(null);
  const [customer, setCustomer] = useState<CustomerDetails | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<{ code: BookingErrorCode; message: string } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const ticket = useRef<string | null>(null);
  const datesRequest = useRef(0);
  const slotsRequest = useRef(0);

  const loadDates = useCallback(
    async (serviceId: string, visibleMonth: Date) => {
      const requestId = ++datesRequest.current;
      setDates((prev) => ({ status: "loading", data: prev.data }));
      const { from, to } = monthRange(visibleMonth);
      const result = await safely(getAvailableDatesAction({ slug: shop.slug, serviceId, from, to }));
      if (requestId !== datesRequest.current) return;
      setDates(
        result.ok
          ? { status: "ready", data: result.data }
          : { status: "error", data: [], error: result.message },
      );
    },
    [shop.slug],
  );

  const loadSlots = useCallback(
    async (serviceId: string, day: string) => {
      const requestId = ++slotsRequest.current;
      setSlots({ status: "loading", data: [] });
      const result = await safely(getAvailableSlotsAction({ slug: shop.slug, serviceId, date: day }));
      if (requestId !== slotsRequest.current) return null;
      setSlots(
        result.ok
          ? { status: "ready", data: result.data }
          : { status: "error", data: [], error: result.message },
      );
      return result.ok ? result.data : null;
    },
    [shop.slug],
  );

  const selectService = useCallback(
    (next: PublicService) => {
      const changed = next.id !== service?.id;
      setService(next);
      setNotice(null);
      setStep("datetime");
      if (changed) {
        setSlot(null);
        setSlots({ status: "idle", data: [] });
        void loadDates(next.id, month);
        if (date) void loadSlots(next.id, date);
      }
    },
    [service?.id, month, date, loadDates, loadSlots],
  );

  const changeMonth = useCallback(
    (next: Date) => {
      setMonth(next);
      if (service) void loadDates(service.id, next);
    },
    [service, loadDates],
  );

  const selectDate = useCallback(
    (day: string) => {
      if (!service) return;
      setDate(day);
      setSlot(null);
      void loadSlots(service.id, day);
    },
    [service, loadSlots],
  );

  const selectSlot = useCallback((next: AvailableSlot) => {
    setSlot(next);
    setNotice(null);
    setSubmitError(null);
    setStep("details");
  }, []);

  /** El horario se perdió: avisar, volver a fecha/hora y refrescar disponibilidad. */
  const handleSlotLost = useCallback(
    (message: string) => {
      setNotice(message);
      setSlot(null);
      setStep("datetime");
      if (service) {
        void loadDates(service.id, month);
        if (date) void loadSlots(service.id, date);
      }
    },
    [service, month, date, loadDates, loadSlots],
  );

  /** Guarda los datos, obtiene el ticket (valida Turnstile en el servidor) y, antes de mostrar el resumen, vuelve a verificar el horario. */
  const submitDetails = useCallback(
    async (details: CustomerDetails, captchaToken: string) => {
      setCustomer(details);
      setSubmitError(null);
      if (!service || !date || !slot) return;
      setIsChecking(true);
      const verified = await safely(requestBookingTicketAction({ slug: shop.slug, captchaToken }));
      if (!verified.ok) {
        setIsChecking(false);
        setSubmitError(verified);
        return;
      }
      ticket.current = verified.data.ticket;
      const fresh = await loadSlots(service.id, date);
      setIsChecking(false);
      if (fresh && !fresh.some((s) => s.startsAt === slot.startsAt)) {
        handleSlotLost(bookingErrorMessages.slot_unavailable);
        return;
      }
      setStep("review");
    },
    [service, date, slot, shop.slug, loadSlots, handleSlotLost],
  );

  /** Crea la reserva. La base de datos valida de nuevo de forma atómica. */
  const confirm = useCallback(async () => {
    if (!service || !slot || !customer || !ticket.current || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);
    const result = await safely(
      createBookingAction(
        { slug: shop.slug, serviceId: service.id, startsAt: slot.startsAt, customer, consentVersion },
        ticket.current,
      ),
    );

    if (result.ok) {
      router.push(appointmentPath(shop.slug, result.data.cancel_token, { isNew: true }));
      return; // se mantiene "enviando" hasta que cambie la página
    }

    setIsSubmitting(false);
    if (slotLostCodes.has(result.code)) {
      handleSlotLost(result.message);
    } else if (detailsErrorCodes.has(result.code) || ticketErrorCodes.has(result.code)) {
      setSubmitError(result);
      setStep("details");
    } else {
      setSubmitError(result);
    }
  }, [service, slot, customer, isSubmitting, shop.slug, consentVersion, router, handleSlotLost]);

  const goTo = useCallback((target: BookingStep) => {
    setSubmitError(null);
    setStep(target);
  }, []);

  return {
    step,
    goTo,
    service,
    selectService,
    month,
    changeMonth,
    dates,
    date,
    selectDate,
    slots,
    slot,
    selectSlot,
    customer,
    submitDetails,
    isChecking,
    confirm,
    isSubmitting,
    notice,
    dismissNotice: () => setNotice(null),
    submitError,
  };
}

export type BookingFlow = ReturnType<typeof useBookingFlow>;
