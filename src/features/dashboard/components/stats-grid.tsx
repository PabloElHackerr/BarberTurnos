import { formatCurrency } from "@/lib/format";

import type { DashboardStats } from "../queries";

type Cell = { label: string; value: string; hint?: string; accent?: boolean };

/** Indicadores principales. Una sola superficie dividida, no tarjetas sueltas. */
export function StatsGrid({ stats, currency }: { stats: DashboardStats; currency: string }) {
  const cells: Cell[] = [
    {
      label: "Turnos de hoy",
      value: String(stats.today_total),
      hint: stats.today_pending > 0 ? `${stats.today_pending} por atender` : "Ninguno pendiente",
      accent: true,
    },
    { label: "Próximas reservas", value: String(stats.upcoming), hint: "Pendientes y confirmadas" },
    { label: "Clientes registrados", value: String(stats.customers) },
    { label: "Completadas este mes", value: String(stats.month_completed) },
    {
      label: "Canceladas este mes",
      value: String(stats.month_cancelled),
      hint: stats.month_no_show > 0 ? `${stats.month_no_show} no asistieron` : undefined,
    },
    {
      label: "Ingresos del mes",
      value: formatCurrency(Number(stats.month_revenue_completed), currency),
      hint: `Estimado: ${formatCurrency(Number(stats.month_revenue_projected), currency)} con las reservas del mes`,
    },
  ];

  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card/50 md:grid-cols-3 xl:grid-cols-6">
      {cells.map((cell) => (
        <div key={cell.label} className="flex flex-col gap-1 border-b border-r p-4 [&:nth-child(2n)]:border-r-0 md:[&:nth-child(2n)]:border-r md:[&:nth-child(3n)]:border-r-0 xl:border-b-0 xl:[&:nth-child(3n)]:border-r xl:last:border-r-0">
          <dt className="text-xs text-muted-foreground">{cell.label}</dt>
          <dd className={`text-2xl font-semibold tabular-nums ${cell.accent ? "text-primary" : ""}`}>{cell.value}</dd>
          {cell.hint && <dd className="text-xs text-muted-foreground">{cell.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}
