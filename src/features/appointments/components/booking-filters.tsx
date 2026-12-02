"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { statusLabels } from "@/features/admin/status";

type Filters = { q?: string; estado?: string; desde?: string; hasta?: string };

const statusOptions = [
  { value: "active", label: "Activas (pendientes y confirmadas)" },
  { value: "unclosed", label: "Por cerrar (ya pasaron)" },
  { value: "all", label: "Todos los estados" },
  ...(["pending", "confirmed", "completed", "cancelled", "no_show"] as const).map((s) => ({
    value: s,
    label: statusLabels[s],
  })),
];

/** Filtros en la URL: se pueden compartir, recargar y usar con atrás/adelante. */
export function BookingFilters({ initial }: { initial: Filters }) {
  const router = useRouter();
  const pathname = usePathname();
  const [f, setF] = useState<Filters>({ estado: "all", ...initial });

  function apply(next: Filters) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v && !(k === "estado" && v === "all")) params.set(k, v);
    router.push(params.size ? `${pathname}?${params}` : pathname);
  }

  const hasFilters = Boolean(initial.q || initial.desde || initial.hasta || (initial.estado && initial.estado !== "all"));

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        apply(f);
      }}
      className="grid grid-cols-1 gap-3 rounded-xl border bg-card/50 p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_auto_auto_auto]"
    >
      <div className="relative min-w-0 sm:col-span-2 lg:col-span-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={f.q ?? ""}
          onChange={(e) => setF({ ...f, q: e.target.value })}
          placeholder="Buscar por nombre o celular"
          aria-label="Buscar por nombre o celular"
          className="h-10 pl-9"
        />
      </div>
      <Select value={f.estado ?? "all"} onValueChange={(v) => apply({ ...f, estado: v })}>
        <SelectTrigger className="h-10 w-full min-w-0" aria-label="Estado">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statusOptions.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex min-w-0 items-center gap-2 sm:col-span-2 lg:col-span-1">
        <Input
          type="date"
          value={f.desde ?? ""}
          onChange={(e) => setF({ ...f, desde: e.target.value })}
          aria-label="Desde"
          className="h-10 min-w-0 flex-1"
        />
        <span className="text-sm text-muted-foreground">a</span>
        <Input
          type="date"
          value={f.hasta ?? ""}
          min={f.desde}
          onChange={(e) => setF({ ...f, hasta: e.target.value })}
          aria-label="Hasta"
          className="h-10 min-w-0 flex-1"
        />
      </div>
      <Button type="submit" className="h-10">
        Buscar
      </Button>
      {hasFilters && (
        <Button type="button" variant="ghost" className="h-10" onClick={() => apply({})}>
          <X aria-hidden />
          Limpiar
        </Button>
      )}
    </form>
  );
}
