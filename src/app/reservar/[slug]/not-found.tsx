import { Scissors } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <Scissors className="size-8 text-primary" aria-hidden />
        <h1 className="font-heading text-2xl font-semibold">No encontramos esta página</h1>
        <p className="text-muted-foreground">
          Revisa que el enlace esté completo. Si te lo envió tu barbería, pídele que te lo comparta de nuevo.
        </p>
      </div>
    </main>
  );
}
