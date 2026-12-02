"use client";

import { ExternalLink, Menu } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

import { AdminNav } from "./admin-nav";

export function MobileNav({ shopName, canManage, bookingUrl }: { shopName: string; canManage: boolean; bookingUrl: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menú">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 bg-sidebar p-4 pb-6">
        <SheetHeader className="px-1 pb-4">
          <SheetTitle className="font-heading text-xl">{shopName}</SheetTitle>
        </SheetHeader>
        <AdminNav canManage={canManage} onNavigate={() => setOpen(false)} />
        <a
          href={bookingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ExternalLink className="size-4" aria-hidden />
          Ver página de reservas
        </a>
      </SheetContent>
    </Sheet>
  );
}
