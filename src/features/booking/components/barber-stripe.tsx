import { cn } from "@/lib/utils";

/** Franja diagonal de poste de barbero (elemento de marca). */
export function BarberStripe({ className }: { className?: string }) {
  return <div aria-hidden className={cn("barber-stripe h-1.5 w-full opacity-90", className)} />;
}
