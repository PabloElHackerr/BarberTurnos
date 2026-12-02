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
import { bookingFormSchema, type BookingForm, type BookingFormInput, type CustomerDetails } from "../schemas";

type Props = {
  defaultValues: CustomerDetails | null;
  consentText: string;
  privacyHref: string;
  isChecking: boolean;
  serverError: string | null;
  onSubmit: (values: CustomerDetails, captchaToken: string) => Promise<void>;
};

/** Nombre, celular y correo opcional. Sin cuentas ni contraseñas. */
export function DetailsStep({ defaultValues, consentText, privacyHref, isChecking, serverError, onSubmit }: Props) {
  const form = useForm<BookingFormInput, unknown, BookingForm>({
    resolver: zodResolver(bookingFormSchema),
    // La autorización nunca viene marcada, ni siquiera al volver a este paso.
    defaultValues: { fullName: "", phone: "", email: "", ...defaultValues, consent: false },
    mode: "onTouched",
  });
  const { errors } = form.formState;
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaRound, setCaptchaRound] = useState(0);

  async function submit({ fullName, phone, email }: BookingForm) {
    if (!captchaToken) return;
    await onSubmit({ fullName, phone, email }, captchaToken);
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

      <div className="flex flex-col gap-2">
        <label htmlFor="consent" className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
          <input
            id="consent"
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-primary"
            aria-invalid={!!errors.consent}
            aria-describedby={errors.consent ? "consent-error" : undefined}
            {...form.register("consent")}
          />
          <span>{consentText}</span>
        </label>
        <a
          href={privacyHref}
          target="_blank"
          rel="noopener"
          className="self-start pl-8 text-sm text-primary underline underline-offset-4"
        >
          Leer la política de tratamiento de datos
        </a>
        <FieldError id="consent-error">{errors.consent?.message}</FieldError>
      </div>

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
