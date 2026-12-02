/** Resultado estándar de las acciones del panel. */
export type AdminResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

const messages: Record<string, string> = {
  forbidden: "No tienes permiso para hacer esto.",
  slot_unavailable: "Ese horario ya está ocupado o fuera del horario de atención.",
  overlapping_hours: "Hay tramos de horario que se solapan en el mismo día.",
  invalid_hours: "Revisa los horarios: la hora de cierre debe ser posterior a la de apertura.",
  invalid_service: "Revisa los datos del servicio (precio y duración).",
  booking_not_found: "No se encontró la reserva.",
  booking_not_active: "Esta reserva ya no está activa.",
  invalid_status_transition: "Ese cambio de estado no está permitido.",
  booking_not_started: "Solo puedes marcarla así cuando la cita ya haya empezado.",
  staff_not_found: "No hay un barbero activo para este servicio.",
  service_not_found: "El servicio no existe o fue archivado.",
  invalid_phone: "El número de teléfono no es válido.",
  invalid_customer_name: "Escribe el nombre completo del cliente.",
  invalid_email: "El correo electrónico no es válido.",
  invalid_start: "Elige la fecha y la hora.",
  starts_in_past: "No se puede reprogramar una cita a una fecha u hora que ya pasó.",
  booking_already_cancelled: "Esta reserva ya estaba cancelada.",
  booking_completed: "Una cita completada no se puede modificar.",
  notes_too_long: "Las notas son demasiado largas.",
  "23505": "Ya existe un registro con esos datos.",
  "23P01": "Ese horario se cruza con otro existente.",
  "42501": "No tienes permiso para hacer esto.",
};

/** Traduce errores de Supabase/PostgREST a mensajes claros (sin detalles técnicos). */
export function adminError(error: { message?: string; code?: string } | null | undefined): AdminResult<never> {
  const key = error?.message && messages[error.message] ? error.message : error?.code ?? "";
  if (process.env.NODE_ENV !== "production" && !messages[key]) {
    console.error("[admin] error no mapeado:", error);
  }
  return { ok: false, error: messages[key] ?? "No se pudo completar la acción. Intenta de nuevo." };
}

export function invalid(message = "Revisa los datos ingresados."): AdminResult<never> {
  return { ok: false, error: message };
}
