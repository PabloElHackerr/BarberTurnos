import type { Metadata } from "next";
import { Scissors } from "lucide-react";

import { BarberStripe } from "@/features/booking/components/barber-stripe";
import { LoginForm } from "@/features/auth/components/login-form";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = { title: "Entrar al panel", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border bg-card/60">
        <BarberStripe />
        <div className="flex flex-col gap-6 p-6 sm:p-8">
          <div className="flex flex-col gap-2">
            <Scissors className="size-6 text-primary" aria-hidden />
            <h1 className="font-heading text-3xl font-semibold tracking-tight">{siteConfig.name}</h1>
            <p className="text-sm text-muted-foreground">Ingresa para gestionar tu agenda.</p>
          </div>
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  );
}
