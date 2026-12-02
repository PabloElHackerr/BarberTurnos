"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { safeFormAction } from "@/lib/call-action";

import { changePasswordAction, type PasswordState } from "../actions";
import { FormError, NewPasswordFields } from "./password-fields";

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, formAction, isPending] = useActionState<PasswordState, FormData>(safeFormAction(changePasswordAction), { error: null });

  return (
    <form action={formAction} className="flex flex-col gap-5 rounded-xl border p-5">
      <h2 className="font-heading text-xl font-semibold">Cambiar contraseña</h2>
      {/* Para que el gestor de contraseñas sepa qué cuenta actualizar. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="current">Contraseña actual</FieldLabel>
          <Input id="current" name="current" type="password" autoComplete="current-password" required className="h-11 text-base" />
        </Field>
        <NewPasswordFields />
      </FieldGroup>
      <FormError>{state.error}</FormError>
      {state.done && (
        <p role="status" className="text-sm text-primary">
          Contraseña actualizada. Cerramos tus otras sesiones.
        </p>
      )}
      <Button type="submit" size="lg" className="h-11 self-start" disabled={isPending}>
        {isPending && <Loader2 className="animate-spin" aria-hidden />}
        Cambiar contraseña
      </Button>
    </form>
  );
}
