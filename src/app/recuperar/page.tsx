import type { Metadata } from "next";

import { AuthCard } from "@/features/auth/components/auth-card";
import { RecoveryForm } from "@/features/auth/components/recovery-form";

export const metadata: Metadata = { title: "Recuperar contraseña", robots: { index: false } };

export default function RecoveryPage() {
  return (
    <AuthCard title="Recuperar contraseña" description="Te enviaremos un enlace para elegir una contraseña nueva.">
      <RecoveryForm />
    </AuthCard>
  );
}
