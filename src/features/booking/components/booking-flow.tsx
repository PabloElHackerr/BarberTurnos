"use client";

import { ArrowLeft, CircleAlert, X } from "lucide-react";
import { useEffect, useRef } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatLongDate, formatTime } from "@/lib/format";

import { bookingSteps, useBookingFlow, type BookingStep } from "../hooks/use-booking-flow";
import type { PublicBarbershop } from "../types";
import { DateTimeStep } from "./datetime-step";
import { DetailsStep } from "./details-step";
import { ReviewStep } from "./review-step";
import { ServiceStep } from "./service-step";

const previousStep: Partial<Record<BookingStep, BookingStep>> = {
  datetime: "service",
  details: "datetime",
  review: "details",
};

type Props = {
  shop: PublicBarbershop;
  /** Autorización de datos vigente, ya con el nombre de la barbería. */
  consent: { version: string; text: string };
};

/** Flujo de reserva en 4 pasos: servicio → fecha y hora → datos → confirmar. */
export function BookingFlow({ shop, consent }: Props) {
  const flow = useBookingFlow(shop, consent.version);
  const index = bookingSteps.findIndex((s) => s.id === flow.step);
  const current = bookingSteps[index];
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Al cambiar de paso: llevar el foco al título (lectores de pantalla) y subir en móviles.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [flow.step]);

  const back = previousStep[flow.step];

  return (
    <section aria-labelledby="step-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div
          className="flex gap-1.5"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={bookingSteps.length}
          aria-valuenow={index + 1}
          aria-label={`Paso ${index + 1} de ${bookingSteps.length}`}
        >
          {bookingSteps.map((s, i) => (
            <span
              key={s.id}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= index ? "bg-primary" : "bg-border"}`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          {back && (
            <Button
              variant="ghost"
              size="icon"
              className="-ml-2 shrink-0"
              onClick={() => flow.goTo(back)}
              aria-label="Volver al paso anterior"
            >
              <ArrowLeft />
            </Button>
          )}
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground">
              Paso {index + 1} de {bookingSteps.length}
            </span>
            <h2
              id="step-heading"
              ref={headingRef}
              tabIndex={-1}
              className="scroll-mt-4 font-heading text-2xl font-semibold tracking-tight outline-none"
            >
              {current.title}
            </h2>
          </div>
        </div>
      </div>

      {flow.step !== "service" && <SelectionRecap shop={shop} flow={flow} />}

      {flow.notice && (
        <Alert variant="destructive" className="border-destructive/40">
          <CircleAlert aria-hidden />
          <AlertDescription className="pr-6">{flow.notice}</AlertDescription>
          <button
            type="button"
            onClick={flow.dismissNotice}
            aria-label="Cerrar aviso"
            className="absolute top-2.5 right-2.5 rounded p-1 text-destructive/80 hover:text-destructive"
          >
            <X className="size-4" />
          </button>
        </Alert>
      )}

      <div key={flow.step} className="animate-in fade-in-0 duration-300 motion-reduce:animate-none">
        {flow.step === "service" && (
          <ServiceStep
            services={shop.services}
            selectedId={flow.service?.id ?? null}
            currency={shop.currency}
            onSelect={flow.selectService}
          />
        )}
        {flow.step === "datetime" && <DateTimeStep shop={shop} flow={flow} />}
        {flow.step === "details" && (
          <DetailsStep
            consentText={consent.text}
            privacyHref={`/reservar/${shop.slug}/privacidad`}
            defaultValues={flow.customer}
            isChecking={flow.isChecking}
            serverError={flow.submitError?.message ?? null}
            onSubmit={flow.submitDetails}
          />
        )}
        {flow.step === "review" && <ReviewStep shop={shop} flow={flow} />}
      </div>
    </section>
  );
}

/** Lo elegido hasta ahora, con acceso directo para cambiarlo. */
function SelectionRecap({ shop, flow }: { shop: PublicBarbershop; flow: ReturnType<typeof useBookingFlow> }) {
  if (!flow.service) return null;
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card/50 px-4 py-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate">
          <span className="font-medium">{flow.service.name}</span>
          <span className="text-muted-foreground"> · {formatCurrency(flow.service.price, shop.currency)}</span>
        </span>
        <button
          type="button"
          onClick={() => flow.goTo("service")}
          className="shrink-0 text-primary underline-offset-4 hover:underline"
        >
          Cambiar
        </button>
      </div>
      {flow.slot && flow.step !== "datetime" && (
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-muted-foreground first-letter:uppercase">
            {formatLongDate(flow.slot.startsAt, shop.timezone)}, {formatTime(flow.slot.startsAt, shop.timezone)}
          </span>
          <button
            type="button"
            onClick={() => flow.goTo("datetime")}
            className="shrink-0 text-primary underline-offset-4 hover:underline"
          >
            Cambiar
          </button>
        </div>
      )}
    </div>
  );
}
