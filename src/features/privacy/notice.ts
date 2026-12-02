import type { PublicClient } from "@/lib/supabase/public";
import { formatPhone } from "@/lib/phone";

export type PrivacyNotice = { version: string; checkbox_text: string; body: string };

type Shop = { name: string; address: string | null; city: string | null; phone: string | null; whatsapp_phone: string | null };

/** Texto vigente de la autorización. La base rechaza cualquier otra versión al reservar. */
export async function fetchPrivacyNotice(client: PublicClient): Promise<PrivacyNotice> {
  const { data, error } = await client.rpc("get_privacy_notice");
  if (error || !data) throw new Error("No se pudo cargar la política de tratamiento de datos");
  return data as PrivacyNotice;
}

/** Completa el texto con los datos de la barbería, que es la responsable del tratamiento. */
export function fillNotice(text: string, shop: Shop): string {
  const contact = shop.phone ?? shop.whatsapp_phone;
  const values: Record<string, string> = {
    barberia: shop.name,
    direccion: [shop.address, shop.city].filter(Boolean).join(", ") || "Colombia",
    contacto: contact ? formatPhone(contact) : "en el local",
  };
  return text.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);
}

export type NoticeBlock = { type: "heading"; text: string } | { type: "paragraph"; text: string } | { type: "list"; items: string[] };

/** Formato mínimo del texto: "## título", "- elemento" y párrafos. Nunca genera HTML. */
export function parseNotice(body: string): NoticeBlock[] {
  const blocks: NoticeBlock[] = [];
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (!line) continue;
    if (line.startsWith("## ")) blocks.push({ type: "heading", text: line.slice(3) });
    else if (!line.startsWith("- ")) blocks.push({ type: "paragraph", text: line });
    else if (last?.type === "list") last.items.push(line.slice(2));
    else blocks.push({ type: "list", items: [line.slice(2)] });
  }
  return blocks;
}
