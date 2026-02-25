import {
  Activity,
  BarChart3,
  CalendarClock,
  FileText,
  FolderKanban,
  HeartPulse,
  LayoutDashboard,
  Package,
  Pill,
  Settings2,
  Users2,
  Wallet
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  requiredPermissions?: string[];
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    group: "Operacao",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      {
        label: "Agenda",
        href: "/agenda",
        icon: CalendarClock,
        requiredPermissions: ["agenda.read"]
      },
      {
        label: "Atendimentos",
        href: "/atendimentos",
        icon: HeartPulse,
        requiredPermissions: ["agenda.read"]
      },
      {
        label: "Internacao",
        href: "/internacao",
        icon: Activity,
        requiredPermissions: ["agenda.read"]
      }
    ]
  },
  {
    group: "Cadastros",
    items: [
      {
        label: "Clientes e Tutores",
        href: "/clientes",
        icon: Users2,
        requiredPermissions: ["customers.read", "customers.write"]
      },
      {
        label: "Produtos e Servicos",
        href: "/catalogo",
        icon: Package,
        requiredPermissions: ["catalog.manage", "stock.read"]
      },
      {
        label: "Vacinas",
        href: "/vacinas",
        icon: Pill,
        requiredPermissions: ["vaccines.read", "vaccines.write"]
      },
      {
        label: "Exames",
        href: "/exames",
        icon: FolderKanban,
        requiredPermissions: ["agenda.read"]
      }
    ]
  },
  {
    group: "Financeiro",
    items: [
      {
        label: "Caixa",
        href: "/caixa",
        icon: Wallet,
        requiredPermissions: ["finance.read"]
      },
      {
        label: "Relatorios",
        href: "/relatorios",
        icon: FileText,
        requiredPermissions: ["reports.read"]
      }
    ]
  },
  {
    group: "Gestao",
    items: [
      {
        label: "Indicadores",
        href: "/indicadores",
        icon: BarChart3,
        requiredPermissions: ["reports.read"]
      }
    ]
  },
  {
    group: "Configuracoes",
    items: [
      {
        label: "Sistema",
        href: "/configuracoes",
        icon: Settings2,
        requiredPermissions: ["users.manage"]
      }
    ]
  }
];
