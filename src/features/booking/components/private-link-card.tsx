"use client";

import { Check, Copy, MessageCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

type Props = { url: string; shareText: string };

/** Enlace privado de la cita: copiar o guardarlo en WhatsApp. */
export function PrivateLinkCard({ url, shareText }: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Enlace copiado");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("No se pudo copiar. Mantén presionado el enlace para copiarlo.");
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex flex-col gap-1">
        <p className="font-medium">Guarda el enlace de tu cita</p>
        <p className="text-sm text-muted-foreground">
          Es privado: con él puedes consultar o cancelar tu cita. No lo compartas con otras personas.
        </p>
      </div>
      <p className="truncate rounded-md border bg-background/60 px-3 py-2 font-mono text-xs text-muted-foreground select-all">
        {url}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={copy} className="h-10">
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copiado" : "Copiar enlace"}
        </Button>
        <Button variant="outline" asChild className="h-10">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle aria-hidden />
            Guardar en WhatsApp
          </a>
        </Button>
      </div>
    </div>
  );
}
