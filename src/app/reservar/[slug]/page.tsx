import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { BarberStripe } from "@/features/booking/components/barber-stripe";
import { BarbershopHeader, OpeningHours } from "@/features/booking/components/barbershop-header";
import { BookingFlow } from "@/features/booking/components/booking-flow";
import { slugSchema } from "@/features/booking/schemas";
import { fetchPublicBarbershop } from "@/features/booking/service";
import { fetchPrivacyNotice, fillNotice } from "@/features/privacy/notice";
import { createPublicClient } from "@/lib/supabase/public";

// Una sola consulta por petición aunque la usen metadata y página.
const getShop = cache(async (rawSlug: string) => {
  const slug = slugSchema.safeParse(rawSlug);
  if (!slug.success) return null;
  return fetchPublicBarbershop(createPublicClient(), slug.data);
});

export async function generateMetadata({ params }: PageProps<"/reservar/[slug]">): Promise<Metadata> {
  const shop = await getShop((await params).slug);
  if (!shop) return { title: "Barbería no encontrada" };
  return {
    title: `Reservar en ${shop.name}`,
    description: shop.description ?? `Reserva tu turno en ${shop.name} en menos de un minuto.`,
    openGraph: { title: `Reservar en ${shop.name}`, description: shop.description ?? undefined },
  };
}

export default async function BookingPage({ params }: PageProps<"/reservar/[slug]">) {
  const shop = await getShop((await params).slug);
  if (!shop) notFound();
  const notice = await fetchPrivacyNotice(createPublicClient());

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-10 sm:px-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-14 lg:pt-14">
      <aside className="flex flex-col gap-5 lg:sticky lg:top-14 lg:self-start">
        <BarbershopHeader shop={shop} />
        <div className="hidden lg:block">
          <OpeningHours shop={shop} />
        </div>
      </aside>

      <BarberStripe className="my-6 lg:hidden" />

      <div className="flex flex-col gap-8 lg:rounded-2xl lg:border lg:bg-card/40 lg:p-8">
        <BarberStripe className="-mt-8 mb-0 hidden rounded-t-2xl lg:-mx-8 lg:block lg:w-auto" />
        <BookingFlow
          shop={shop}
          consent={{ version: notice.version, text: fillNotice(notice.checkbox_text, shop) }}
        />
        <div className="border-t pt-5 lg:hidden">
          <OpeningHours shop={shop} />
        </div>
      </div>
    </main>
  );
}
