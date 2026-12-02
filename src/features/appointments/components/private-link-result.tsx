"use client";

import { Check, Copy, MessageCircle } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/lib/phone";

/**
 * Enlace privado recién generado. Se muestra una sola vez: la base de datos
 * guarda solo su hash, así que no se puede volver a consultar.
 */
export function PrivateLinkResult({ link, phone, message }: { link: string; phone?: string; message: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
      <p className="text-sm">
        Envíale este enlace al cliente: con él puede ver o cancelar su cita. Por seguridad solo se muestra ahora;
        si se pierde, puedes generar uno nuevo desde la reserva.
      </p>
      <code className="block truncate rounded-md bg-background px-3 py-2 text-xs">{link}</code>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copy}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copiado" : "Copiar enlace"}
        </Button>
        {phone && (
          <Button type="button" size="sm" asChild>
            <a href={whatsappLink(phone, `${message}\n${link}`)} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden />
              Enviar por WhatsApp
            </a>
          </Button>
        )}
      </div>
    </div>
  );
}
