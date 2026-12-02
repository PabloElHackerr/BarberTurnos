import Link from "next/link";
import { CalendarClock, Scissors } from "lucide-react";

import { Button } from "@/components/ui/button";
import { routes, siteConfig } from "@/config/site";

/**
 * Página raíz de la plataforma. Los clientes llegan directamente al enlace
 * de su barbería (/reservar/[slug]); esta página es para los barberos.
 */
export default function HomePage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl border bg-card text-primary">
          <Scissors className="size-6" aria-hidden />
        </div>
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">{siteConfig.name}</h1>
          <p className="text-muted-foreground">
            Agenda online para barberías. Tus clientes reservan desde un enlace y tú gestionas
            todo desde un solo panel.
          </p>
        </div>
        <Button asChild size="lg">
          <Link href={routes.admin}>
            <CalendarClock aria-hidden />
            Entrar al panel
          </Link>
        </Button>
      </div>
    </main>
  );
}
