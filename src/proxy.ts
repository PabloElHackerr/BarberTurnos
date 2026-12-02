import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Solo rutas que usan sesión. La página pública de reservas no la necesita.
  matcher: ["/admin/:path*", "/login", "/auth/:path*"],
};
