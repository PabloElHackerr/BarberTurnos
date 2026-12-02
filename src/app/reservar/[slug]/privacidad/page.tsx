import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { slugSchema } from "@/features/booking/schemas";
import { fetchPublicBarbershop } from "@/features/booking/service";
import { fetchPrivacyNotice, fillNotice, parseNotice } from "@/features/privacy/notice";
import { createPublicClient } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "Tratamiento de datos personales" };

export default async function PrivacyPage({ params }: PageProps<"/reservar/[slug]/privacidad">) {
  const slug = slugSchema.safeParse((await params).slug);
  if (!slug.success) notFound();
  const client = createPublicClient();
  const [shop, notice] = await Promise.all([fetchPublicBarbershop(client, slug.data), fetchPrivacyNotice(client)]);
  if (!shop) notFound();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 sm:px-6">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Tratamiento de datos personales</h1>
      <p className="text-sm text-muted-foreground">
        {shop.name}. Versión {notice.version}.
      </p>
      {parseNotice(fillNotice(notice.body, shop)).map((block, i) => {
        if (block.type === "heading") return <h2 key={i} className="mt-4 font-heading text-xl font-semibold">{block.text}</h2>;
        if (block.type === "paragraph") return <p key={i} className="leading-relaxed">{block.text}</p>;
        return (
          <ul key={i} className="flex list-disc flex-col gap-1 pl-5 leading-relaxed">
            {block.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        );
      })}
      <Link href={`/reservar/${shop.slug}`} className="mt-4 text-primary underline underline-offset-4">
        Ir a reservar
      </Link>
    </main>
  );
}
