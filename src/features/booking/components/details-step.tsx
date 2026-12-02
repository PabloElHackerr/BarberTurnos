"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { TurnstileWidget } from "@/features/captcha/turnstile-widget";

import { BOOKING_CAPTCHA_ACTION } from "../captcha-action";
import { customerDetailsSchema, type CustomerDetails, type CustomerDetailsInput } from "../schemas";

type Props = {
  defaultValues: CustomerDetails | null;
  isChecking: boolean;
  serverError: string | null;
  onSubmit: (values: CustomerDetails, captchaToken: string) => Promise<void>;
};

/** Nombre, celular y correo opcional. Sin cuentas ni contraseñas. */
export function DetailsStep({ defaultValues, isChecking, serverError, onSubmit }: Props) {
  const form = useForm<CustomerDetailsInput, unknown, CustomerDetails>({
    resolver: zodResolver(customerDetailsSchema),
    defaultValues: defaultValues ?? { fullName: "", phone: "", email: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaRound, setCaptchaRound] = useState(0);

  async function submit(values: CustomerDetails) {
    if (!captchaToken) return;
    await onSubmit(values, captchaToken);
    // Si seguimos en este paso hubo un error y el token ya se gastó: pedir otro.
    setCaptchaRound((n) => n + 1);
  }

  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate className="flex flex-col gap-6">
      <FieldGroup>
        <Field data-invalid={!!errors.fullName}>
          <FieldLabel htmlFor="fullName">Nombre completo</FieldLabel>
          <Input
            id="fullName"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            className="h-11 text-base"
            aria-invalid={!!errors.fullName}
            {...form.register("fullName")}
          />
          <FieldError>{errors.fullName?.message}</FieldError>
        </Field>

        <Field data-invalid={!!errors.phone}>
          <FieldLabel htmlFor="phone">Celular o WhatsApp</FieldLabel>
          <Input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="next"
            placeholder="300 123 4567"
            className="h-11 text-base"
            aria-invalid={!!errors.phone}
            {...form.register("phone")}
          />
          {errors.phone ? (
            <FieldError>{errors.phone.message}</FieldError>
          ) : (
            <FieldDescription>Lo usamos solo para contactarte por esta cita.</FieldDescription>
          )}
        </Field>

        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">
            Correo electrónico <span className="font-normal text-muted-foreground">(opcional)</span>
          </FieldLabel>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            enterKeyHint="done"
            className="h-11 text-base"
            aria-invalid={!!errors.email}
            {...form.register("email")}
          />
          <FieldError>{errors.email?.message}</FieldError>
        </Field>
      </FieldGroup>

      <TurnstileWidget key={captchaRound} action={BOOKING_CAPTCHA_ACTION} onToken={setCaptchaToken} />

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

      <Button type="submit" size="lg" className="h-12 text-base" disabled={isChecking || !captchaToken}>
        {isChecking ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            Verificando…
          </>
        ) : (
          "Revisar reserva"
        )}
      </Button>
    </form>
  );
}
