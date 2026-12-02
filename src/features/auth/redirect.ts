import { routes } from "@/config/site";

/** Solo se permite volver a rutas internas del panel (evita redirecciones abiertas). */
export function safeNext(next: string | null | undefined): string {
  return next && /^\/admin(\/[\w-]+)*\/?(\?[\w=&%.+-]*)?$/.test(next) ? next : routes.admin;
}
