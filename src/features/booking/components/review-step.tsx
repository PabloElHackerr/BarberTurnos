"use client";

import { CircleAlert, Loader2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatMinutesSpan } from "@/lib/format";
import { normalizePhone } from "@/lib/phone";

import type { BookingFlow } from "../hooks/use-booking-flow";
import type { PublicBarbershop } from "../types";
import { BookingSummary } from "./booking-summary";

type Props = { shop: PublicBarbershop; flow: BookingFlow };

/** Resumen final. El botón crea la reserva real en la base de datos. */
export function ReviewStep({ shop, flow }: Props) {
  if (!flow.service || !flow.slot || !flow.customer) return null;

  return (
    <div className="flex flex-col gap-5">
      <BookingSummary
        barbershopName={shop.name}
        serviceName={flow.service.name}
        price={flow.service.price}
        durationMin={flow.service.duration_min}
        startsAt={flow.slot.startsAt}
        endsAt={flow.slot.endsAt}
        timeZone={shop.timezone}
        currency={shop.currency}
        customerName={flow.customer.fullName}
        customerPhone={normalizePhone(flow.customer.phone)}
      />

      {shop.allow_customer_cancellation && (
        <p className="text-sm text-muted-foreground">
          Recibirás un enlace privado para consultar o cancelar tu cita hasta{" "}
          {formatMinutesSpan(shop.cancellation_min_notice_min)} antes.
        </p>
      )}

      {flow.submitError && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription>{flow.submitError.message}</AlertDescription>
        </Alert>
      )}

      <div className="sticky bottom-0 -mx-4 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <Button
          size="lg"
          className="h-12 w-full text-base"
          onClick={flow.confirm}
          disabled={flow.isSubmitting}
        >
          {flow.isSubmitting ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              Confirmando…
            </>
          ) : (
            "Confirmar reserva"
          )}
        </Button>
      </div>
    </div>
  );
}
