"use client";

import { Check, Copy, Download, ExternalLink, MessageCircle } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

/** Enlace público de reservas + código QR (para el espejo, la puerta o redes). */
export function ShareCard({ url, shopName, slug }: { url: string; shopName: string; slug: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#151413", light: "#ffffff" } })
      .then(setSvg)
      .catch(() => setSvg(null));
  }, [url]);

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function downloadPng() {
    const dataUrl = await QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M", color: { dark: "#151413", light: "#ffffff" } });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `qr-reservas-${slug}.png`;
    a.click();
  }

  const message = `Reserva tu cita en ${shopName} aquí: ${url}`;

  return (
    <div className="flex flex-col gap-5 rounded-xl border bg-card/50 p-4 sm:flex-row sm:items-center sm:p-6">
      <div
        className="size-40 shrink-0 self-center overflow-hidden rounded-lg bg-white p-2 [&_svg]:size-full"
        role="img"
        aria-label={`Código QR de ${url}`}
        // SVG generado localmente por la librería qrcode a partir de nuestra propia URL.
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="font-medium">Tu página de reservas</h3>
          <p className="text-sm text-muted-foreground">
            Compártela por WhatsApp o redes, o imprime el código QR para tu local.
          </p>
        </div>
        <code className="block truncate rounded-md bg-background px-3 py-2 text-sm">{url}</code>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copiado" : "Copiar enlace"}
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden />
              Compartir por WhatsApp
            </a>
          </Button>
          <Button size="sm" variant="outline" onClick={downloadPng}>
            <Download aria-hidden />
            Descargar QR
          </Button>
          <Button size="sm" variant="ghost" asChild>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden />
              Abrir
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
