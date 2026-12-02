import {
  CalendarDays,
  Clock,
  LayoutDashboard,
  ListChecks,
  Scissors,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; managerOnly?: boolean };

export const adminNav: NavItem[] = [
  { href: "/admin", label: "Inicio", icon: LayoutDashboard },
  { href: "/admin/turnos", label: "Turnos", icon: ListChecks },
  { href: "/admin/calendario", label: "Calendario", icon: CalendarDays },
  { href: "/admin/clientes", label: "Clientes", icon: Users },
  { href: "/admin/horarios", label: "Horarios", icon: Clock },
  { href: "/admin/servicios", label: "Servicios", icon: Scissors, managerOnly: true },
  { href: "/admin/configuracion", label: "Configuración", icon: Settings, managerOnly: true },
];
