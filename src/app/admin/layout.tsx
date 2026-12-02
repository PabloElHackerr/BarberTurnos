import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { routes } from "@/config/site";
import { canManage, requireAdminContext } from "@/features/auth/session";
import { AdminNav } from "@/features/admin/components/admin-nav";
import { MobileNav } from "@/features/admin/components/mobile-nav";
import { UserMenu } from "@/features/admin/components/user-menu";
import { NotificationsBell } from "@/features/notifications/components/notifications-bell";
import { getRecentNotifications } from "@/features/notifications/queries";
import { BarberStripe } from "@/features/booking/components/barber-stripe";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // Verificación en el servidor (además del proxy y de RLS).
  const ctx = await requireAdminContext();
  const notifications = await getRecentNotifications(ctx);
  const manager = canManage(ctx);

  return (
    <div className="flex min-h-full flex-1">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <BarberStripe />
        <div className="flex flex-1 flex-col gap-6 p-4">
          <Link href="/admin" className="px-3 pt-2 font-heading text-xl leading-tight font-semibold">
            {ctx.shop.name}
          </Link>
          <AdminNav canManage={manager} />
          <a
            href={routes.booking(ctx.shop.slug)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-auto flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ExternalLink className="size-4" aria-hidden />
            Ver página de reservas
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur lg:px-8">
          <MobileNav shopName={ctx.shop.name} canManage={manager} bookingUrl={routes.booking(ctx.shop.slug)} />
          <span className="truncate font-heading text-lg font-semibold lg:hidden">{ctx.shop.name}</span>
          <div className="ml-auto flex items-center gap-1">
            <NotificationsBell
              barbershopId={ctx.shop.id}
              initial={notifications.items}
              initialUnread={notifications.unread}
            />
            <UserMenu ctx={ctx} />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
