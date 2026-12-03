import { NextResponse, type NextRequest } from "next/server";

import { buildCsp, requestNonce } from "@/lib/csp";
import { isHttpsSite } from "@/lib/deployment";
import { publicEnv } from "@/lib/env";
import { updateSession } from "@/lib/supabase/proxy";

/** Rutas que usan sesión. La página pública de reservas no la necesita. */
const SESSION_ROUTES = /^\/(admin|login|auth)(\/|$)/;

export async function proxy(request: NextRequest) {
  const csp = buildCsp({
    nonce: requestNonce(request.headers),
    supabaseUrl: publicEnv().NEXT_PUBLIC_SUPABASE_URL,
    dev: process.env.NODE_ENV === "development",
    https: isHttpsSite(publicEnv().NEXT_PUBLIC_SITE_URL),
  });
  // CSP_REPORT_ONLY=1 avisa en la consola sin bloquear (para estrenar un dominio).
  const header = process.env.CSP_REPORT_ONLY === "1" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";

  // Next lee el nonce de esta cabecera de la PETICIÓN y lo pone en sus scripts.
  const next = () => {
    const headers = new Headers(request.headers);
    headers.delete("Content-Security-Policy");
    headers.delete("Content-Security-Policy-Report-Only");
    headers.set(header, csp);
    return NextResponse.next({ request: { headers } });
  };

  const response = SESSION_ROUTES.test(request.nextUrl.pathname) ? await updateSession(request, next) : next();
  response.headers.set(header, csp);
  return response;
}

export const config = {
  // Todo menos archivos estáticos.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
