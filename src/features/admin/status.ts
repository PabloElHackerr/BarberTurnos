import type { Database } from "@/types/database";

export type BookingStatus = Database["public"]["Enums"]["booking_status"];

export const statusLabels: Record<BookingStatus, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No asistió",
};

/** Clases por estado (mismos colores en lista, detalle y calendario). */
export const statusStyles: Record<BookingStatus, { badge: string; dot: string; event: string }> = {
  pending: {
    badge: "border-status-pending/40 bg-status-pending/10 text-status-pending",
    dot: "bg-status-pending",
    event: "var(--color-status-pending)",
  },
  confirmed: {
    badge: "border-status-confirmed/40 bg-status-confirmed/10 text-status-confirmed",
    dot: "bg-status-confirmed",
    event: "var(--color-status-confirmed)",
  },
  completed: {
    badge: "border-status-completed/40 bg-status-completed/10 text-status-completed",
    dot: "bg-status-completed",
    event: "var(--color-status-completed)",
  },
  cancelled: {
    badge: "border-status-cancelled/40 bg-status-cancelled/10 text-status-cancelled line-through decoration-1",
    dot: "bg-status-cancelled",
    event: "var(--color-status-cancelled)",
  },
  no_show: {
    badge: "border-status-no-show/40 bg-status-no-show/10 text-status-no-show",
    dot: "bg-status-no-show",
    event: "var(--color-status-no-show)",
  },
};

/** Acciones disponibles según el estado (espejo de las transiciones de la base de datos). */
export function availableTransitions(status: BookingStatus, started: boolean): BookingStatus[] {
  switch (status) {
    case "pending":
      return started ? ["confirmed", "completed", "no_show", "cancelled"] : ["confirmed", "cancelled"];
    case "confirmed":
      return started ? ["completed", "no_show", "cancelled"] : ["cancelled"];
    case "no_show":
      return ["confirmed", "completed"];
    default:
      return [];
  }
}
