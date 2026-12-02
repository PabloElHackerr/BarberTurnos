import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function AdminNotFound() {
  return (
    <div className="flex flex-col items-start gap-4 rounded-xl border p-6">
      <h1 className="font-heading text-2xl font-semibold">Esta sección no existe</h1>
      <p className="text-sm text-muted-foreground">Puede que el enlace esté incompleto.</p>
      <Button asChild>
        <Link href="/admin">Volver al inicio</Link>
      </Button>
    </div>
  );
}
