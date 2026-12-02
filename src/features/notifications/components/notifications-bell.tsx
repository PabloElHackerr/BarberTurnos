"use client";

import { Bell, CalendarPlus, CalendarX2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { callAction } from "@/lib/call-action";
import { subscribeAsUser } from "@/lib/supabase/realtime";
import { cn } from "@/lib/utils";

import { markAllNotificationsReadAction } from "../actions";
import type { PanelNotification } from "../queries";

type Props = { barbershopId: string; initial: PanelNotification[]; initialUnread: number };

function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "ayer" : `hace ${days} días`;
}

/**
 * Notificaciones del panel en tiempo real (Supabase Realtime, respeta RLS):
 * al entrar una reserva aparece un aviso y se refrescan los datos visibles.
 */
export function NotificationsBell({ barbershopId, initial, initialUnread }: Props) {
  const router = useRouter();
  const [live, setLive] = useState<PanelNotification[]>([]);
  const [isPending, startTransition] = useTransition();

  useEffect(
    () =>
      subscribeAsUser((supabase) =>
        supabase.channel(`notifications:${barbershopId}`).on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications", filter: `barbershop_id=eq.${barbershopId}` },
          (payload) => {
            const item = payload.new as PanelNotification;
            setLive((prev) => [item, ...prev].slice(0, 15));
            toast(item.title, { description: item.body ?? undefined, icon: <CalendarPlus className="size-4" /> });
            router.refresh();
          },
        ),
      ),
    [barbershopId, router],
  );

  // Las notificaciones en vivo se combinan con las del servidor (sin duplicar).
  const items = [...live, ...initial.filter((n) => !live.some((l) => l.id === n.id))].slice(0, 15);
  // Tras router.refresh() el servidor ya incluye las nuevas: solo se suman las que aún no conoce.
  const unread = initialUnread + live.filter((l) => !l.read_at && !initial.some((n) => n.id === l.id)).length;

  function markAllRead() {
    startTransition(async () => {
      const result = await callAction(markAllNotificationsReadAction());
      if (!result.ok) toast.error(result.error);
      setLive([]);
    });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell aria-hidden />
          <span className="sr-only">Notificaciones ({unread} sin leer)</span>
          {unread > 0 && (
            <span aria-hidden className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-medium">Notificaciones</p>
          {unread > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              disabled={isPending}
              className="text-xs text-primary hover:underline disabled:opacity-50"
            >
              Marcar todo como leído
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            Aquí verás las reservas nuevas y las cancelaciones de tus clientes.
          </p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {items.map((n) => {
              const Icon = n.type === "booking_cancelled" ? CalendarX2 : CalendarPlus;
              const isUnread = !n.read_at;
              return (
                <li key={n.id} className="border-b last:border-b-0">
                  <Link
                    href={n.booking_id ? `/admin/turnos?reserva=${n.booking_id}` : "/admin/turnos"}
                    className={cn("flex gap-3 px-4 py-3 text-sm hover:bg-accent/60", isUnread && "bg-primary/5")}
                  >
                    <Icon
                      className={cn("mt-0.5 size-4 shrink-0", n.type === "booking_cancelled" ? "text-muted-foreground" : "text-primary")}
                      aria-hidden
                    />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium">{n.title}</span>
                      {n.body && <span className="truncate text-muted-foreground">{n.body}</span>}
                      <span className="text-xs text-muted-foreground">{timeAgo(n.created_at)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
