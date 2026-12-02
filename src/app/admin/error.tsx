"use client";

import { Button } from "@/components/ui/button";

// `retry` vuelve a pedir los datos al servidor; `reset` solo repintaría el mismo error.
export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-xl border p-6">
      <h1 className="font-heading text-2xl font-semibold">No se pudo cargar esta sección</h1>
      <p className="text-sm text-muted-foreground">Revisa tu conexión e inténtalo de nuevo. Tus datos no se modificaron.</p>
      <Button onClick={() => retry()}>Reintentar</Button>
    </div>
  );
}
