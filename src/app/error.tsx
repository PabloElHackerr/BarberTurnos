"use client";

import { Button } from "@/components/ui/button";

export default function RootError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div role="alert" className="flex max-w-sm flex-col items-center gap-4 text-center">
        <h1 className="font-heading text-2xl font-semibold">No pudimos cargar la página</h1>
        <p className="text-muted-foreground">Puede ser un problema temporal. Espera unos segundos e inténtalo de nuevo.</p>
        <Button onClick={() => retry()}>Reintentar</Button>
      </div>
    </main>
  );
}
