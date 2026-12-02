"use client";

import { es } from "react-day-picker/locale";
import { getDefaultClassNames } from "react-day-picker";
import { Loader2 } from "lucide-react";
import { useMemo } from "react";

import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { formatLongDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { BookingFlow } from "../hooks/use-booking-flow";
import { fromYmd, groupSlotsByPeriod, lastBookableMonth, todayInTimeZone, toYmd } from "../utils";
import type { PublicBarbershop } from "../types";

type Props = { shop: PublicBarbershop; flow: BookingFlow };

/** Calendario con solo los días que tienen horas libres + horas del día elegido. */
export function DateTimeStep({ shop, flow }: Props) {
  const defaults = getDefaultClassNames();
  const available = useMemo(() => new Set(flow.dates.data), [flow.dates.data]);
  const today = useMemo(() => todayInTimeZone(shop.timezone), [shop.timezone]);
  const lastMonth = useMemo(
    () => lastBookableMonth(shop.timezone, shop.max_days_ahead),
    [shop.timezone, shop.max_days_ahead],
  );
  const datesLoading = flow.dates.status === "loading";

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="date-heading" className="flex flex-col gap-2">
        <h3 id="date-heading" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          Fecha
          {datesLoading && <Loader2 className="size-3.5 animate-spin" aria-label="Cargando días disponibles" />}
        </h3>
        <div className="w-full rounded-xl border bg-card/60 p-2 sm:max-w-md">
          <Calendar
            mode="single"
            locale={es}
            weekStartsOn={1}
            showOutsideDays={false}
            month={flow.month}
            onMonthChange={flow.changeMonth}
            startMonth={today}
            endMonth={lastMonth}
            selected={flow.date ? fromYmd(flow.date) : undefined}
            onSelect={(day) => day && flow.selectDate(toYmd(day))}
            disabled={(day) => datesLoading || !available.has(toYmd(day))}
            modifiers={{ available: (day) => available.has(toYmd(day)) }}
            modifiersClassNames={{ available: "font-semibold text-foreground" }}
            className="w-full bg-transparent p-0 [--cell-size:--spacing(10)] sm:[--cell-size:--spacing(11)]"
            classNames={{ root: cn("w-full", defaults.root) }}
          />
        </div>
        {flow.dates.status === "error" && <p className="text-sm text-destructive">{flow.dates.error}</p>}
        {flow.dates.status === "ready" && flow.dates.data.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No quedan días disponibles este mes. Prueba con el mes siguiente.
          </p>
        )}
      </section>

      {flow.date && (
        <section aria-labelledby="time-heading" className="flex flex-col gap-3" aria-live="polite">
          <h3 id="time-heading" className="text-sm font-medium text-muted-foreground first-letter:uppercase">
            {formatLongDate(`${flow.date}T12:00:00Z`, "UTC")}
          </h3>
          <SlotPicker shop={shop} flow={flow} />
        </section>
      )}
    </div>
  );
}

function SlotPicker({ shop, flow }: Props) {
  if (flow.slots.status === "loading" || flow.slots.status === "idle") {
    return (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Cargando horas disponibles">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-11 rounded-lg" />
        ))}
      </div>
    );
  }
  if (flow.slots.status === "error") {
    return <p className="text-sm text-destructive">{flow.slots.error}</p>;
  }
  if (flow.slots.data.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        Ya no quedan horas libres este día. Elige otra fecha en el calendario.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {groupSlotsByPeriod(flow.slots.data, shop.timezone).map((group) => (
        <div key={group.period} className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">{group.label}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {group.slots.map((s) => {
              const selected = flow.slot?.startsAt === s.startsAt;
              return (
                <button
                  key={s.startsAt}
                  type="button"
                  onClick={() => flow.selectSlot(s)}
                  aria-pressed={selected}
                  className={cn(
                    "h-11 rounded-lg border text-sm tabular-nums transition-colors",
                    "hover:border-primary/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card/40 text-foreground/90",
                  )}
                >
                  {formatTime(s.startsAt, shop.timezone)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
