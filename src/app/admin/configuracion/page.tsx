import { redirect } from "next/navigation";

import { HydratedFieldset } from "@/components/hydrated-fieldset";
import { PageHeader } from "@/features/admin/components/page-header";
import { canManage, requireAdminContext } from "@/features/auth/session";
import { BookingPolicyForm, ShopProfileForm } from "@/features/settings/components/settings-forms";
import { ShareCard } from "@/features/settings/components/share-card";
import { getShopSettings } from "@/features/settings/queries";
import { routes } from "@/config/site";
import { publicEnv } from "@/lib/env";

export const metadata = { title: "Configuración" };

export default async function SettingsPage() {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) redirect("/admin");
  const settings = await getShopSettings(ctx);
  const url = `${publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}${routes.booking(settings.slug)}`;

  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <PageHeader title="Configuración" />
      <section aria-labelledby="share-heading" className="flex flex-col gap-3">
        <h2 id="share-heading" className="sr-only">Compartir</h2>
        <ShareCard url={url} shopName={settings.name} slug={settings.slug} />
      </section>
      <section aria-labelledby="policy-heading" className="flex flex-col gap-3">
        <h2 id="policy-heading" className="font-medium">Reglas de reserva</h2>
        <HydratedFieldset>
          <BookingPolicyForm settings={settings} />
        </HydratedFieldset>
      </section>
      <section aria-labelledby="profile-heading" className="flex flex-col gap-3">
        <h2 id="profile-heading" className="font-medium">Datos de la barbería</h2>
        <p className="-mt-1 text-sm text-muted-foreground">Se muestran en tu página de reservas.</p>
        <HydratedFieldset>
          <ShopProfileForm settings={settings} />
        </HydratedFieldset>
      </section>
    </div>
  );
}
