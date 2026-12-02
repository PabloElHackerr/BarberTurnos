import type { Metadata } from "next";

import { AuthCard } from "@/features/auth/components/auth-card";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = {
  title: "Elegir contraseña nueva",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Contraseña nueva" description="Al menos 10 caracteres, con letras y números.">
      <ResetPasswordForm />
    </AuthCard>
  );
}
