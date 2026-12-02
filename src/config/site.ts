/** Configuración global de la app. Los valores por barbería viven en la base de datos. */
export const siteConfig = {
  name: "Turnos",
  description: "Reserva tu turno en tu barbería en menos de un minuto.",
  /** Valores por defecto para nuevas barberías (cada barbería puede tener los suyos). */
  defaults: {
    locale: "es-CO",
    timezone: "America/Bogota",
    currency: "COP",
    countryCode: "CO",
  },
} as const;

export const routes = {
  login: "/login",
  admin: "/admin",
  booking: (slug: string) => `/reservar/${slug}`,
} as const;
