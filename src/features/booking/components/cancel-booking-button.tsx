"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { cancelBookingAction } from "../actions";
import { safely } from "../errors";

/** Cancela la cita con el token privado (sin iniciar sesión). */
type Props = { token: string; deadlineText: string; onCancelled: () => void | Promise<void> };

export function CancelBookingButton({ token, deadlineText, onCancelled }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function cancel() {
    setError(null);
    startTransition(async () => {
      const result = await safely(cancelBookingAction({ token, reason }));
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOpen(false);
      toast.success("Tu cita fue cancelada");
      await onCancelled();
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !isPending && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="h-11 w-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive">
          Cancelar cita
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Cancelar esta cita?</AlertDialogTitle>
          <AlertDialogDescription>
            El horario quedará libre para otra persona. Esta acción no se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="cancel-reason">
            Motivo <span className="font-normal text-muted-foreground">(opcional)</span>
          </Label>
          <Textarea
            id="cancel-reason"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej.: me surgió un imprevisto"
          />
          <p className="text-xs text-muted-foreground">{deadlineText}</p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Mantener cita</AlertDialogCancel>
          <Button variant="destructive" onClick={cancel} disabled={isPending}>
            {isPending && <Loader2 className="animate-spin" aria-hidden />}
            Sí, cancelar cita
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
