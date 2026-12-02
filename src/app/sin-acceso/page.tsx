import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";
import { signOutAction } from "@/features/auth/actions";
import { getSessionUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Sin acceso", robots: { index: false } };

export default async function NoAccessPage() {
  const user = await getSessionUser();
  if (!user) redirect(routes.login);

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <h1 className="font-heading text-2xl font-semibold">Tu usuario no tiene una barbería asignada</h1>
        <p className="text-muted-foreground">
          Ingresaste como {user.email}. Pide al dueño de la barbería que te agregue al equipo.
        </p>
        <form action={signOutAction}>
          <Button variant="outline" type="submit">
            Cerrar sesión
          </Button>
        </form>
      </div>
    </main>
  );
}
