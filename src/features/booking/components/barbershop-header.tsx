import { Clock, MapPin, MessageCircle, Phone } from "lucide-react";

import { formatPhone, whatsappLink } from "@/lib/phone";

import { summarizeOpeningHours } from "../opening-hours";
import type { PublicBarbershop } from "../types";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

/** Identidad de la barbería: nombre, descripción y datos de contacto. */
export function BarbershopHeader({ shop }: { shop: PublicBarbershop }) {
  const location = [shop.address, shop.city].filter(Boolean).join(", ");
  const mapsUrl = location
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.name}, ${location}`)}`
    : null;

  return (
    <header className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        {shop.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- logo subido por la barbería (dominio variable)
          <img src={shop.logo_url} alt="" className="size-14 shrink-0 rounded-full border object-cover" />
        ) : (
          <div
            aria-hidden
            className="flex size-14 shrink-0 items-center justify-center rounded-full border border-primary/40 font-heading text-xl text-primary"
          >
            {initials(shop.name)}
          </div>
        )}
        <h1 className="font-heading text-[2rem] leading-[1.05] font-semibold tracking-tight text-balance lg:text-[2.75rem]">
          {shop.name}
        </h1>
      </div>

      {shop.description && (
        <p className="max-w-prose text-[0.95rem] leading-relaxed text-muted-foreground">{shop.description}</p>
      )}

      <ul className="flex flex-col gap-2 text-sm">
        {location && (
          <li>
            <a
              href={mapsUrl!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-start gap-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span className="underline-offset-4 hover:underline">{location}</span>
            </a>
          </li>
        )}
        {shop.whatsapp_phone && (
          <li>
            <a
              href={whatsappLink(shop.whatsapp_phone)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <MessageCircle className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="underline-offset-4 hover:underline">WhatsApp {formatPhone(shop.whatsapp_phone)}</span>
            </a>
          </li>
        )}
        {shop.phone && shop.phone !== shop.whatsapp_phone && (
          <li>
            <a
              href={`tel:${shop.phone}`}
              className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <Phone className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="underline-offset-4 hover:underline">{formatPhone(shop.phone)}</span>
            </a>
          </li>
        )}
      </ul>
    </header>
  );
}

/** Horario semanal de atención, agrupando días con el mismo horario. */
export function OpeningHours({ shop }: { shop: PublicBarbershop }) {
  const rows = summarizeOpeningHours(shop.opening_hours);
  return (
    <details className="group text-sm lg:open:pb-0" open>
      <summary className="flex cursor-pointer list-none items-center gap-2 text-muted-foreground select-none [&::-webkit-details-marker]:hidden">
        <Clock className="size-4 text-primary" aria-hidden />
        <span>Horario de atención</span>
      </summary>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 pl-6">
        {rows.map((row) => (
          <div key={row.days} className="contents">
            <dt className="text-muted-foreground">{row.days}</dt>
            <dd className={row.hours === "Cerrado" ? "text-muted-foreground/70" : "text-foreground"}>{row.hours}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
