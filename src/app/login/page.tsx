import type { Metadata } from "next";

import { siteConfig } from "@/config/site";
import { AuthCard } from "@/features/auth/components/auth-card";
import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = { title: "Entrar al panel", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;

  return (
    <AuthCard title={siteConfig.name} description="Ingresa para gestionar tu agenda.">
      <LoginForm
        next={next}
        notice={params.restablecida ? "Contraseña actualizada. Inicia sesión con la nueva." : undefined}
      />
    </AuthCard>
  );
}
