import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Cliente "anónimo" sin sesión para la API pública (página de reservas).
 * No lee ni escribe cookies: actúa siempre con el rol anon, que solo puede
 * ejecutar las funciones públicas de la base de datos.
 */
export function createPublicClient() {
  const env = publicEnv();
  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
}

export type PublicClient = ReturnType<typeof createPublicClient>;
