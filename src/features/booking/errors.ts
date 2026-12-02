import type { ActionResult, BookingErrorCode } from "./types";

/** Mensajes para el cliente final. Nunca se muestran detalles técnicos. */
export const bookingErrorMessages: Record<BookingErrorCode, string> = {
  slot_unavailable:
    "Ese horario acaba de ser reservado por otra persona. Por favor elige otro.",
  too_soon: "Ese horario ya no se puede reservar porque está muy próximo. Elige uno más tarde.",
  outside_booking_window: "Esa fecha aún no está habilitada para reservas.",
  too_many_active_bookings:
    "Ya tienes varias reservas activas con este número. Si necesitas otra, comunícate con la barbería.",
  invalid_phone: "El número de teléfono no es válido.",
  invalid_customer_name: "Escribe tu nombre completo.",
  invalid_email: "El correo electrónico no es válido.",
  notes_too_long: "La nota es demasiado larga.",
  barbershop_not_found: "Esta barbería no está disponible.",
  service_not_found: "Este servicio ya no está disponible. Elige otro.",
  booking_not_found: "No encontramos esta reserva. Revisa que el enlace esté completo.",
  cancellation_not_allowed:
    "Esta barbería no permite cancelar en línea. Comunícate directamente con ella.",
  cancellation_window_closed:
    "Ya pasó el plazo para cancelar en línea. Comunícate directamente con la barbería.",
  booking_completed: "Esta cita ya fue atendida y no se puede cancelar.",
  booking_already_cancelled: "Esta reserva ya estaba cancelada.",
  booking_not_cancellable: "Esta reserva ya no se puede cancelar.",
  consent_required: "Para reservar debes autorizar el tratamiento de tus datos.",
  consent_outdated:
    "La política de tratamiento de datos cambió. Recarga la página para leerla y volver a reservar.",
  rate_limited:
    "Se hicieron demasiadas reservas desde esta conexión. Intenta más tarde o comunícate con la barbería.",
  captcha_failed: "No pudimos comprobar que eres una persona. Inténtalo de nuevo.",
  captcha_unavailable:
    "La verificación de seguridad no está disponible y no podemos tomar la reserva ahora. Intenta en unos minutos o comunícate con la barbería.",
  ticket_invalid: "No pudimos verificar tu solicitud. Vuelve a intentarlo.",
  ticket_expired: "La verificación venció. Confirma tus datos de nuevo para continuar.",
  // El ticket solo se gasta al guardar: si ya se usó, la reserva existe aunque se perdiera la respuesta.
  ticket_used:
    "Parece que tu reserva ya quedó guardada, pero no pudimos mostrarte la confirmación. Comunícate con la barbería antes de volver a reservar.",
  tickets_not_configured:
    "Las reservas en línea no están disponibles en este momento. Comunícate con la barbería.",
  validation_error: "Revisa los datos ingresados.",
  unexpected_error: "Ocurrió un error inesperado. Intenta de nuevo en unos segundos.",
};

const knownCodes = new Set(Object.keys(bookingErrorMessages));

/** Convierte un error de Supabase/PostgREST en un código de negocio conocido. */
export function toBookingErrorCode(error: { message?: string } | null | undefined): BookingErrorCode {
  const message = error?.message ?? "";
  return knownCodes.has(message) ? (message as BookingErrorCode) : "unexpected_error";
}

export function bookingError(code: BookingErrorCode) {
  return { ok: false as const, code, message: bookingErrorMessages[code] };
}

/** Sin conexión (o con el servidor caído) una Server Action lanza: se convierte en un error con mensaje. */
export async function safely<T>(request: Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await request;
  } catch {
    return bookingError("unexpected_error");
  }
}
