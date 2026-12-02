import { formatCurrency, formatDuration, formatLongDate, formatTime } from "@/lib/format";
import { formatPhone } from "@/lib/phone";

type Props = {
  barbershopName: string;
  serviceName: string;
  price: number;
  durationMin: number;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  currency: string;
  customerName?: string;
  customerPhone?: string | null;
  staffName?: string | null;
  code?: string;
};

/** Detalle de una cita. Se usa en el resumen previo y en la página "Mi cita". */
export function BookingSummary(props: Props) {
  const rows: [string, string][] = [
    ["Fecha", formatLongDate(props.startsAt, props.timeZone)],
    [
      "Hora",
      `${formatTime(props.startsAt, props.timeZone)} – ${formatTime(props.endsAt, props.timeZone)}`,
    ],
    ["Servicio", props.serviceName],
    ["Duración", formatDuration(props.durationMin)],
    ["Precio", formatCurrency(props.price, props.currency)],
    ["Barbería", props.barbershopName],
  ];
  if (props.staffName) rows.push(["Te atiende", props.staffName]);
  if (props.customerName) rows.push(["A nombre de", props.customerName]);
  if (props.customerPhone) rows.push(["Celular", formatPhone(props.customerPhone)]);
  if (props.code) rows.push(["Código", props.code]);

  return (
    <dl className="divide-y divide-border/70 rounded-xl border bg-card/60">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
          <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
          <dd
            className={
              label === "Precio"
                ? "text-right font-medium tabular-nums text-primary"
                : label === "Código"
                  ? "text-right font-mono tracking-wider"
                  : "text-right first-letter:uppercase"
            }
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
