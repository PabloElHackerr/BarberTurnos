"use client";

import { Check } from "lucide-react";

import { formatCurrency, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { PublicService } from "../types";

type Props = {
  services: PublicService[];
  selectedId: string | null;
  currency: string;
  onSelect: (service: PublicService) => void;
};

/** Lista de servicios. Un toque selecciona y avanza al siguiente paso. */
export function ServiceStep({ services, selectedId, currency, onSelect }: Props) {
  if (services.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        Esta barbería todavía no tiene servicios disponibles para reservar en línea.
      </p>
    );
  }

  return (
    <ul className="-mx-1 flex flex-col" role="list">
      {services.map((service) => {
        const selected = service.id === selectedId;
        return (
          <li key={service.id} className="border-b border-border/70 last:border-b-0">
            <button
              type="button"
              onClick={() => onSelect(service)}
              aria-pressed={selected}
              className={cn(
                "group flex w-full items-start gap-4 rounded-lg px-3 py-4 text-left transition-colors",
                "hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                selected && "bg-accent/70",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-center gap-2 font-medium">
                  {service.name}
                  {selected && <Check className="size-4 text-primary" aria-label="Seleccionado" />}
                </span>
                {service.description && (
                  <span className="text-sm leading-snug text-muted-foreground">{service.description}</span>
                )}
                <span className="text-xs text-muted-foreground">{formatDuration(service.duration_min)}</span>
              </span>
              <span className="shrink-0 pt-0.5 font-medium tabular-nums text-primary">
                {formatCurrency(service.price, currency)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
