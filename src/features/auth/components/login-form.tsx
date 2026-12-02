"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { TurnstileWidget } from "@/features/captcha/turnstile-widget";

import { safeFormAction } from "@/lib/call-action";

import { signInAction, type LoginState } from "../actions";
import { FormError } from "./password-fields";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [state, formAction, isPending] = useActionState<LoginState, FormData>(
    async (prev, formData) => {
      const next = await safeFormAction(signInAction)(prev, formData);
      setRound((n) => n + 1); // el token ya se gastó: pedir otro
      return next;
    },
    { error: null, email: "" },
  );

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="captchaToken" value={captchaToken ?? ""} />
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="email">Correo electrónico</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.email}
            className="h-11 text-base"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Contraseña</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="h-11 text-base"
          />
        </Field>
      </FieldGroup>

      <TurnstileWidget key={round} action="login" onToken={setCaptchaToken} />

      {state.error ? (
        <FormError>{state.error}</FormError>
      ) : (
        notice && (
          <p role="status" className="text-sm text-primary">
            {notice}
          </p>
        )
      )}

      <Button type="submit" size="lg" className="h-11" disabled={isPending || !captchaToken}>
        {isPending && <Loader2 className="animate-spin" aria-hidden />}
        Entrar al panel
      </Button>
      <Link href="/recuperar" className="text-sm text-primary underline underline-offset-4">
        ¿Olvidaste tu contraseña?
      </Link>
    </form>
  );
}
