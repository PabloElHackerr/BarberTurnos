import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppointmentView } from "@/features/booking/components/appointment-view";
import { slugSchema } from "@/features/booking/schemas";
import { fetchPublicBarbershop } from "@/features/booking/service";
import { publicEnv } from "@/lib/env";
import { createPublicClient } from "@/lib/supabase/public";

// Página privada: nunca indexar ni cachear.
export const metadata: Metadata = {
  title: "Mi cita",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function AppointmentPage({ params, searchParams }: PageProps<"/reservar/[slug]/cita">) {
  const slug = slugSchema.safeParse((await params).slug);
  if (!slug.success) notFound();
  const shop = await fetchPublicBarbershop(createPublicClient(), slug.data);
  if (!shop) notFound();

  return (
    <AppointmentView
      slug={shop.slug}
      shopName={shop.name}
      siteUrl={publicEnv().NEXT_PUBLIC_SITE_URL}
      isNew={(await searchParams).nueva === "1"}
    />
  );
}
