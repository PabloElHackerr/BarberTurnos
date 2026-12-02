"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";

import { safeFormAction } from "@/lib/call-action";

import { resetPasswordAction, type PasswordState } from "../actions";
import { recoveryTokenSchema } from "../password";
import { FormError, NewPasswordFields } from "./password-fields";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** El token del correo llega en el fragmento (#): solo viaja en el cuerpo del POST. */
export function ResetPasswordForm() {
  const token = useSyncExternalStore<string | null>(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
  const [state, formAction, isPending] = useActionState<PasswordState, FormData>(safeFormAction(resetPasswordAction), { error: null });

  if (token === null) return null;
  const requestAnother = (
    <Link href="/recuperar" className="text-sm text-primary underline underline-offset-4">
      Solicitar un enlace nuevo
    </Link>
  );
  if (!recoveryTokenSchema.safeParse(token).success) {
    return (
      <div className="flex flex-col gap-4">
        <FormError>Este enlace está incompleto o no es válido.</FormError>
        {requestAnother}
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="token" value={token} />
      <FieldGroup>
        <NewPasswordFields />
      </FieldGroup>
      <FormError>{state.error}</FormError>
      <Button type="submit" size="lg" className="h-11" disabled={isPending}>
        {isPending && <Loader2 className="animate-spin" aria-hidden />}
        Guardar contraseña
      </Button>
      {requestAnother}
    </form>
  );
}
