import { routes } from "./site";

/**
 * Enlace privado "Mi cita". El token va en el FRAGMENTO (#): el navegador nunca
 * lo envía al servidor, así que no queda en registros de peticiones, proxies
 * ni cabeceras Referer.
 */
export function appointmentPath(slug: string, token: string, options?: { isNew?: boolean }) {
  return `${routes.booking(slug)}/cita${options?.isNew ? "?nueva=1" : ""}#${token}`;
}

export function appointmentUrl(siteUrl: string, slug: string, token: string) {
  return `${siteUrl.replace(/\/$/, "")}${appointmentPath(slug, token)}`;
}
