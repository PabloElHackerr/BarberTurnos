/** Tipos del flujo público de reservas (forma de las respuestas de las RPC). */

export type PublicService = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  duration_min: number;
};

export type PublicStaff = {
  id: string;
  display_name: string;
  photo_url: string | null;
  service_ids: string[];
};

export type OpeningHoursRange = {
  weekday: number; // 0 = domingo … 6 = sábado
  start_time: string; // "09:00"
  end_time: string; // "13:00"
};

export type PublicBarbershop = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  instagram_url: string | null;
  timezone: string;
  currency: string;
  locale: string;
  max_days_ahead: number;
  allow_customer_cancellation: boolean;
  cancellation_min_notice_min: number;
  services: PublicService[];
  staff: PublicStaff[];
  opening_hours: OpeningHoursRange[];
};

export type AvailableSlot = {
  startsAt: string; // ISO UTC
  endsAt: string;
};

export type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

export type BookingSummary = {
  id: string;
  code: string;
  status: BookingStatus;
  starts_at: string;
  ends_at: string;
  service_name: string;
  price: number;
  duration_min: number;
  staff_id: string;
  staff_name: string | null;
};

export type CreatedBooking = BookingSummary & { cancel_token: string };

export type BookingDetails = BookingSummary & {
  customer_name: string;
  cancelled_at: string | null;
  cancellation_deadline: string;
  can_cancel: boolean;
  barbershop: {
    name: string;
    slug: string;
    address: string | null;
    city: string | null;
    phone: string | null;
    whatsapp_phone: string | null;
    timezone: string;
    currency: string;
    locale: string;
    allow_customer_cancellation: boolean;
    cancellation_min_notice_min: number;
  };
};

/** Resultado de una operación que puede fallar con un error de negocio conocido. */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: BookingErrorCode; message: string };

export type BookingErrorCode =
  | "slot_unavailable"
  | "too_soon"
  | "outside_booking_window"
  | "too_many_active_bookings"
  | "invalid_phone"
  | "invalid_customer_name"
  | "invalid_email"
  | "notes_too_long"
  | "barbershop_not_found"
  | "service_not_found"
  | "booking_not_found"
  | "cancellation_not_allowed"
  | "cancellation_window_closed"
  | "booking_completed"
  | "booking_already_cancelled"
  | "booking_not_cancellable"
  | "consent_required"
  | "consent_outdated"
  | "rate_limited"
  | "captcha_failed"
  | "captcha_unavailable"
  | "ticket_invalid"
  | "ticket_expired"
  | "ticket_used"
  | "tickets_not_configured"
  | "validation_error"
  | "unexpected_error";
