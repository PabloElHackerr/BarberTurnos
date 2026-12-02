"use client";

import "./globals.css";

/** Último recurso: reemplaza al layout raíz, por eso define su propio documento. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es-CO" className="dark h-full">
      <body className="flex min-h-full flex-col">
        <title>Error · Turnos</title>
        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <h1 className="text-2xl font-semibold">Algo salió mal</h1>
          <p className="text-muted-foreground">Espera unos segundos e inténtalo de nuevo.</p>
          <button onClick={() => retry()} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">
            Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
