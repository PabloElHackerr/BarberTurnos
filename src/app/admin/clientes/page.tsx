import { Search } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/features/admin/components/page-header";
import { requireAdminContext } from "@/features/auth/session";
import { CustomerSheet } from "@/features/customers/components/customer-sheet";
import { CUSTOMERS_PAGE_SIZE, getCustomer, listCustomers, type CustomerSort } from "@/features/customers/queries";
import { formatInTimeZone } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";

export const metadata = { title: "Clientes" };

const sorts: { value: CustomerSort; label: string }[] = [
  { value: "recientes", label: "Recientes" },
  { value: "visitas", label: "Más visitas" },
  { value: "nombre", label: "Nombre" },
];

export default async function CustomersPage({ searchParams }: PageProps<"/admin/clientes">) {
  const ctx = await requireAdminContext();
  const raw = await searchParams;
  const q = typeof raw.q === "string" ? raw.q.slice(0, 80) : "";
  const sort = sorts.some((s) => s.value === raw.orden) ? (raw.orden as CustomerSort) : "recientes";
  const page = Math.min(1000, Math.max(1, Number(raw.pagina) || 1));
  const customerId = typeof raw.cliente === "string" && /^[0-9a-f-]{36}$/i.test(raw.cliente) ? raw.cliente : null;

  const [list, detail] = await Promise.all([
    listCustomers(ctx, { q, page, sort }),
    customerId ? getCustomer(ctx, customerId) : Promise.resolve(null),
  ]);
  const tz = ctx.shop.timezone;
  const pages = Math.max(1, Math.ceil(list.total / CUSTOMERS_PAGE_SIZE));

  const href = (changes: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (sort !== "recientes") p.set("orden", sort);
    if (page > 1) p.set("pagina", String(page));
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    return p.size ? `/admin/clientes?${p}` : "/admin/clientes";
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Clientes" description={`${list.total} ${list.total === 1 ? "cliente" : "clientes"}`} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form role="search" action="/admin/clientes" className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={q} placeholder="Buscar por nombre o celular" aria-label="Buscar clientes" className="h-10 pl-9" />
          {sort !== "recientes" && <input type="hidden" name="orden" value={sort} />}
        </form>
        <nav aria-label="Ordenar" className="flex gap-1 rounded-lg border p-1">
          {sorts.map((s) => (
            <Link
              key={s.value}
              href={href({ orden: s.value === "recientes" ? null : s.value, pagina: null })}
              aria-current={s.value === sort ? "true" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm",
                s.value === sort ? "bg-accent font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </div>

      {list.items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          {q ? "Ningún cliente coincide con la búsqueda." : "Los clientes aparecerán aquí cuando hagan su primera reserva."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card/50">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Cliente</th>
                <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">Correo</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Visitas</th>
                <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">Última visita</th>
                <th scope="col" className="hidden px-4 py-2.5 font-medium lg:table-cell">Próxima cita</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.items.map((c) => (
                <tr key={c.id} className="relative hover:bg-accent/50">
                  <td className="px-4 py-3">
                    <Link href={href({ cliente: c.id })} scroll={false} className="after:absolute after:inset-0 focus-visible:outline-none">
                      <span className="block font-medium">{c.full_name}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">{formatPhone(c.phone_e164)}</span>
                    </Link>
                  </td>
                  <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{c.email ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.completed_bookings}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    {c.last_visit_at ? formatInTimeZone(c.last_visit_at, "d MMM yyyy", tz) : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="hidden px-4 py-3 lg:table-cell">
                    {c.next_booking_at ? (
                      <span className="first-letter:uppercase">{formatInTimeZone(c.next_booking_at, "EEE d MMM", tz)}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Paginación" className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Página {list.page} de {pages}</span>
          <div className="flex gap-2">
            {list.page > 1 && (
              <Button variant="outline" size="sm" asChild>
                <Link href={href({ pagina: String(list.page - 1) })}>Anterior</Link>
              </Button>
            )}
            {list.page < pages && (
              <Button variant="outline" size="sm" asChild>
                <Link href={href({ pagina: String(list.page + 1) })}>Siguiente</Link>
              </Button>
            )}
          </div>
        </nav>
      )}

      {detail && (
        <CustomerSheet
          key={`${detail.customer.id}-${detail.customer.full_name}-${detail.customer.notes}-${detail.customer.email}`}
          customer={detail.customer}
          bookings={detail.bookings}
          consent={detail.consent}
          timeZone={tz}
          currency={ctx.shop.currency}
        />
      )}
    </div>
  );
}
