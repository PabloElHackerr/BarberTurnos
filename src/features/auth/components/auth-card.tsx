import { Scissors } from "lucide-react";

import { BarberStripe } from "@/features/booking/components/barber-stripe";

/** Marco común de inicio de sesión y recuperación de contraseña. */
export function AuthCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border bg-card/60">
        <BarberStripe />
        <div className="flex flex-col gap-6 p-6 sm:p-8">
          <div className="flex flex-col gap-2">
            <Scissors className="size-6 text-primary" aria-hidden />
            <h1 className="font-heading text-3xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
