"use client";

import { Loader2, Mail, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/features/admin/components/status-badge";
import { callAction } from "@/lib/call-action";
import { formatCurrency, formatInTimeZone, formatTime } from "@/lib/format";
import { formatPhone, whatsappLink } from "@/lib/phone";

import { updateCustomerAction } from "../actions";
import type { CustomerBooking, CustomerConsent, CustomerRow } from "../queries";

type Props = { customer: CustomerRow; bookings: CustomerBooking[]; consent: CustomerConsent | null; timeZone: string; currency: string };

export function CustomerSheet({ customer, bookings, consent, timeZone, currency }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [form, setForm] = useState({ fullName: customer.full_name, email: customer.email ?? "", notes: customer.notes ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const dirty =
    form.fullName !== customer.full_name || form.email !== (customer.email ?? "") || form.notes !== (customer.notes ?? "");

  function close() {
    const params = new URLSearchParams(searchParams);
    params.delete("cliente");
    router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await callAction(updateCustomerAction({ id: customer.id, ...form }));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Cliente actualizado");
      router.refresh();
    });
  }

  const stats = [
    { label: "Visitas", value: String(customer.completed_bookings) },
    { label: "Canceladas", value: String(customer.cancelled_bookings) },
    { label: "No asistió", value: String(customer.no_show_bookings) },
    { label: "Total pagado", value: formatCurrency(Number(customer.total_spent), currency) },
  ];

  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent
        className="w-full gap-0 overflow-y-auto sm:max-w-md"
        // El foco va al panel, no a un campo: en el celular no se abre el teclado.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <SheetHeader className="gap-2 border-b pb-4">
          <SheetTitle className="font-heading text-2xl">{customer.full_name}</SheetTitle>
          <SheetDescription>
            Cliente desde {formatInTimeZone(customer.created_at, "MMMM 'de' yyyy", timeZone)}
          </SheetDescription>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="outline" size="sm" asChild>
              <a href={`tel:${customer.phone_e164}`}>
                <Phone aria-hidden />
                {formatPhone(customer.phone_e164)}
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={whatsappLink(customer.phone_e164)} target="_blank" rel="noopener noreferrer">
                <MessageCircle aria-hidden />
                WhatsApp
              </a>
            </Button>
            {customer.email && (
              <Button variant="outline" size="sm" asChild>
                <a href={`mailto:${customer.email}`}>
                  <Mail aria-hidden />
                  Correo
                </a>
              </Button>
            )}
          </div>
        </SheetHeader>

        <div className="flex flex-col gap-6 p-4">
          <dl className="grid grid-cols-4 overflow-hidden rounded-lg border text-center">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col gap-0.5 border-r p-2 last:border-r-0">
                <dt className="text-[11px] text-muted-foreground">{s.label}</dt>
                <dd className="text-sm font-semibold tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="history-heading" className="flex flex-col gap-2">
            <h3 id="history-heading" className="text-sm font-medium">Historial de citas</h3>
            {bookings.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin citas registradas.</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {bookings.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/turnos?reserva=${b.id}`} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-accent/50">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="first-letter:uppercase">
                          {formatInTimeZone(b.starts_at, "EEE d MMM yyyy", timeZone)} · {formatTime(b.starts_at, timeZone)}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">{b.service_name}</span>
                      </span>
                      <StatusBadge status={b.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="consent-heading" className="flex flex-col gap-1 text-sm">
            <h3 id="consent-heading" className="font-medium">Autorización de datos personales</h3>
            <p className="text-muted-foreground">
              {consent
                ? `Aceptada en línea el ${formatInTimeZone(consent.accepted_at, "d 'de' MMMM 'de' yyyy", timeZone)}, ${formatTime(consent.accepted_at, timeZone)} (versión ${consent.notice_version}).`
                : "Sin autorización en línea. Si lo registraste tú, pídele su autorización."}
            </p>
          </section>

          <form onSubmit={save} className="flex flex-col gap-4">
            <h3 className="text-sm font-medium">Datos del cliente</h3>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="cu-name">Nombre</FieldLabel>
                <Input id="cu-name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required maxLength={120} />
              </Field>
              <Field>
                <FieldLabel htmlFor="cu-email">Correo</FieldLabel>
                <Input id="cu-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="cu-notes">Notas (estilo y preferencias de corte)</FieldLabel>
                <Textarea id="cu-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} rows={3} />
              </Field>
            </FieldGroup>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="self-end" disabled={!dirty || isPending}>
              {isPending && <Loader2 className="animate-spin" aria-hidden />}
              Guardar cambios
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
