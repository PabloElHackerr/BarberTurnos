import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

const ADMIN_PREFIX = "/admin";
const LOGIN_PATH = "/login";

/**
 * Refresca la sesión de Supabase en cada petición y hace una verificación
 * optimista de acceso a /admin. NO es la única barrera: los layouts del panel
 * verifican de nuevo la sesión y la base de datos aplica RLS.
 * `next` crea la respuesta con las cabeceras vigentes (incluidas las cookies refrescadas).
 */
export async function updateSession(request: NextRequest, next: () => NextResponse) {
  let response = next();
  const env = publicEnv();

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = next();
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // getClaims() valida la firma del JWT; no usar getSession() para autorizar.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);
  const { pathname } = request.nextUrl;

  // Las Server Actions gestionan solas la sesión vencida (requireAdminContext): un 307 rompería
  // su respuesta y el usuario vería un error en lugar del login.
  const isAction = request.headers.has("next-action");

  if (!isAuthenticated && !isAction && pathname.startsWith(ADMIN_PREFIX)) {
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = "";
    url.searchParams.set("next", pathname + request.nextUrl.search);
    return redirectWithCookies(url, response);
  }

  if (isAuthenticated && !isAction && pathname === LOGIN_PATH) {
    const url = request.nextUrl.clone();
    url.pathname = ADMIN_PREFIX;
    url.search = "";
    return redirectWithCookies(url, response);
  }

  return response;
}

/** Conserva las cookies de sesión refrescadas al redirigir. */
function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
