"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { routes } from "@/config/site";
import { TurnstileWidget } from "@/features/captcha/turnstile-widget";

import { safeFormAction } from "@/lib/call-action";

import { requestRecoveryAction, type RecoveryState } from "../actions";
import { FormError } from "./password-fields";

export function RecoveryForm() {
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [state, formAction, isPending] = useActionState<RecoveryState, FormData>(
    async (prev, formData) => {
      const next = await safeFormAction(requestRecoveryAction)(prev, formData);
      setRound((n) => n + 1); // el token ya se gastó
      return next;
    },
    { error: null, sent: false },
  );

  if (state.sent) {
    return (
      <div className="flex flex-col gap-4 text-sm">
        <p role="status">
          Si ese correo tiene una cuenta, en unos minutos recibirá un enlace. Revisa también la carpeta de spam.
        </p>
        <Link href={routes.login} className="text-primary underline underline-offset-4">
          Volver a iniciar sesión
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="captchaToken" value={captchaToken ?? ""} />
      <Field>
        <FieldLabel htmlFor="email">Correo electrónico</FieldLabel>
        <Input id="email" name="email" type="email" autoComplete="email" required className="h-11 text-base" />
      </Field>
      <TurnstileWidget key={round} action="recuperar" onToken={setCaptchaToken} />
      <FormError>{state.error}</FormError>
      <Button type="submit" size="lg" className="h-11" disabled={isPending || !captchaToken}>
        {isPending && <Loader2 className="animate-spin" aria-hidden />}
        Enviar enlace
      </Button>
      <Link href={routes.login} className="text-sm text-primary underline underline-offset-4">
        Volver a iniciar sesión
      </Link>
    </form>
  );
}
