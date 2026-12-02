"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";

import { createClient } from "./client";

type Client = ReturnType<typeof createClient>;

/**
 * Suscripción de Realtime con la sesión del usuario. Antes de unirse al canal se
 * autentica el socket con el JWT de la sesión (leída de las cookies): sin esto
 * el socket puede quedar con la clave anónima y RLS filtraría todos los eventos.
 * Devuelve la función para cancelar la suscripción.
 */
export function subscribeAsUser(build: (client: Client) => RealtimeChannel): () => void {
  const supabase = createClient();
  let channel: RealtimeChannel | null = null;
  let cancelled = false;

  void (async () => {
    const { data } = await supabase.auth.getSession();
    if (cancelled || !data.session) return;
    await supabase.realtime.setAuth(data.session.access_token);
    if (cancelled) return;
    channel = build(supabase).subscribe();
  })();

  return () => {
    cancelled = true;
    if (channel) void supabase.removeChannel(channel);
  };
}
