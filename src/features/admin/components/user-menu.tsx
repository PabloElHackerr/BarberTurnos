import { KeyRound, LogOut, Store } from "lucide-react";
import Link from "next/link";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { signOutAction, switchShopAction } from "@/features/auth/actions";
import type { AdminContext } from "@/features/auth/session";

const roleLabels = { owner: "Dueño", admin: "Administrador", staff: "Barbero" } as const;

export function UserMenu({ ctx }: { ctx: AdminContext }) {
  const name = ctx.user.name ?? ctx.user.email ?? "Usuario";
  const initials = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full border" aria-label="Menú de usuario">
          <span className="text-xs font-semibold">{initials}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate">{name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">
            {roleLabels[ctx.role]} · {ctx.shop.name}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ctx.shops
          .filter((s) => s.id !== ctx.shop.id)
          .map((s) => (
            <form key={s.id} action={switchShopAction}>
              <input type="hidden" name="shopId" value={s.id} />
              <DropdownMenuItem asChild>
                <button type="submit" className="w-full">
                  <Store aria-hidden />
                  <span className="truncate">Cambiar a {s.name}</span>
                </button>
              </DropdownMenuItem>
            </form>
          ))}
        {ctx.shops.length > 1 && <DropdownMenuSeparator />}
        <DropdownMenuItem asChild>
          <Link href="/admin/cuenta">
            <KeyRound aria-hidden />
            Cambiar contraseña
          </Link>
        </DropdownMenuItem>
        <form action={signOutAction}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full">
              <LogOut aria-hidden />
              Cerrar sesión
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
