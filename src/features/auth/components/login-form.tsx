"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { signInAction, type LoginState } from "../actions";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, formAction, isPending] = useActionState<LoginState, FormData>(signInAction, {
    error: null,
    email: "",
  });

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="next" value={next ?? ""} />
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

      {(state.error || notice) && (
        <p role="alert" className="text-sm text-destructive">
          {state.error ?? notice}
        </p>
      )}

      <Button type="submit" size="lg" className="h-11" disabled={isPending}>
        {isPending && <Loader2 className="animate-spin" aria-hidden />}
        Entrar al panel
      </Button>
    </form>
  );
}
