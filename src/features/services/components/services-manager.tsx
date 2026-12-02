"use client";

import { Archive, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { callAction } from "@/lib/call-action";
import { formatCurrency, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

import { archiveServiceAction, setServiceActiveAction } from "../actions";
import type { AdminService } from "../queries";
import { ServiceFormDialog } from "./service-form-dialog";

export function ServicesManager({ services, currency }: { services: AdminService[]; currency: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AdminService | null | "new">(null);
  const [archiving, setArchiving] = useState<AdminService | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggle(s: AdminService, value: boolean) {
    startTransition(async () => {
      const result = await callAction(setServiceActiveAction(s.id, value));
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(value ? `${s.name} ya se puede reservar` : `${s.name} quedó oculto de la página de reservas`);
        router.refresh();
      }
    });
  }

  function archive() {
    const s = archiving;
    if (!s) return;
    setArchiving(null);
    startTransition(async () => {
      const result = await callAction(archiveServiceAction(s.id));
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(`${s.name} eliminado`);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <Plus aria-hidden />
          Nuevo servicio
        </Button>
      </div>

      {services.length === 0 ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          Aún no tienes servicios. Crea el primero para empezar a recibir reservas.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card/50">
          {services.map((s) => (
            <li key={s.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3", !s.is_active && "opacity-60")}>
              <span className="flex min-w-0 flex-1 basis-56 flex-col">
                <span className="font-medium">{s.name}</span>
                {s.description && <span className="truncate text-sm text-muted-foreground">{s.description}</span>}
              </span>
              <span className="w-20 text-sm text-muted-foreground">{formatDuration(s.duration_min)}</span>
              <span className="w-24 text-right text-sm tabular-nums">{formatCurrency(s.price, currency)}</span>
              <span className="flex items-center gap-1">
                <Switch
                  checked={s.is_active}
                  disabled={isPending}
                  onCheckedChange={(v) => toggle(s, v)}
                  aria-label={`${s.name}: ${s.is_active ? "activo" : "inactivo"}`}
                />
                <Button variant="ghost" size="icon" onClick={() => setEditing(s)} aria-label={`Editar ${s.name}`}>
                  <Pencil aria-hidden />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setArchiving(s)} aria-label={`Eliminar ${s.name}`}>
                  <Archive aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <ServiceFormDialog
          key={editing === "new" ? "new" : editing.id}
          open
          onOpenChange={(open) => !open && setEditing(null)}
          service={editing === "new" ? null : editing}
        />
      )}

      <AlertDialog open={archiving !== null} onOpenChange={(open) => !open && setArchiving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{archiving?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Dejará de aparecer en el panel y en tu página de reservas. Las citas ya reservadas con este servicio se
              mantienen y su historial no se pierde.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={archive}>
              Eliminar servicio
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
