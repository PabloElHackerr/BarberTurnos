"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { customerDetailsSchema, type CustomerDetails, type CustomerDetailsInput } from "../schemas";

type Props = {
  defaultValues: CustomerDetails | null;
  isChecking: boolean;
  serverError: string | null;
  onSubmit: (values: CustomerDetails) => void;
};

/** Nombre, celular y correo opcional. Sin cuentas ni contraseñas. */
export function DetailsStep({ defaultValues, isChecking, serverError, onSubmit }: Props) {
  const form = useForm<CustomerDetailsInput, unknown, CustomerDetails>({
    resolver: zodResolver(customerDetailsSchema),
    defaultValues: defaultValues ?? { fullName: "", phone: "", email: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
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

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

      <Button type="submit" size="lg" className="h-12 text-base" disabled={isChecking}>
        {isChecking ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            Verificando horario…
          </>
        ) : (
          "Revisar reserva"
        )}
      </Button>
    </form>
  );
}
