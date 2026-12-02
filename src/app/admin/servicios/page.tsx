import { redirect } from "next/navigation";

import { PageHeader } from "@/features/admin/components/page-header";
import { canManage, requireAdminContext } from "@/features/auth/session";
import { ServicesManager } from "@/features/services/components/services-manager";
import { listServices } from "@/features/services/queries";

export const metadata = { title: "Servicios" };

export default async function ServicesPage() {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) redirect("/admin");
  const services = await listServices(ctx);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Servicios" description="Precios en pesos colombianos. La duración define cuánto tiempo se reserva." />
      <ServicesManager services={services} currency={ctx.shop.currency} />
    </div>
  );
}
