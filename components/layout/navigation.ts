import {
  Activity,
  BarChart3,
  BookOpen,
  Boxes,
  CalendarDays,
  CalendarClock,
  FileSearch,
  FileText,
  FolderKanban,
  HeartPulse,
  LayoutDashboard,
  Package,
  PawPrint,
  Pill,
  ReceiptText,
  Scissors,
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
    group: "Operação",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      {
        label: "Agenda",
        href: "/agenda",
        icon: CalendarClock,
        requiredPermissions: ["agenda.read"]
      },
      {
        label: "Banho e Tosa",
        href: "/banho-e-tosa",
        icon: Scissors,
        requiredPermissions: ["agenda.read"]
      },
      {
        label: "Calendário",
        href: "/calendario",
        icon: CalendarDays,
        requiredPermissions: [
          "agenda.read",
          "vaccines.read",
          "exams.read",
          "packages.manage"
        ]
      },
      {
        label: "Atendimentos",
        href: "/atendimentos",
        icon: HeartPulse,
        requiredPermissions: ["agenda.read"]
      },
      {
        label: "Internação",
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
        label: "Clientes",
        href: "/clientes",
        icon: Users2,
        requiredPermissions: ["customers.read", "customers.write"]
      },
      {
        label: "Pets",
        href: "/pets",
        icon: PawPrint,
        requiredPermissions: ["pets.read", "pets.write"]
      },
      {
        label: "Produtos e Serviços",
        href: "/catalogo",
        icon: Package,
        requiredPermissions: [
          "catalog.manage",
          "packages.manage",
          "loyalty.manage",
          "stock.read",
          "stock.manage"
        ]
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
        requiredPermissions: ["exams.read", "exams.write"]
      },
      {
        label: "Estoque",
        href: "/estoque",
        icon: Boxes,
        requiredPermissions: ["stock.read", "stock.manage"]
      }
    ]
  },
  {
    group: "Financeiro",
    items: [
      {
        label: "Orçamentos",
        href: "/orcamentos",
        icon: ReceiptText,
        requiredPermissions: ["quotes.read", "quotes.write", "quotes.convert"]
      },
      {
        label: "Caixa",
        href: "/caixa",
        icon: Wallet,
        requiredPermissions: ["finance.read"]
      },
      {
        label: "Relatórios",
        href: "/relatorios",
        icon: FileText,
        requiredPermissions: ["reports.read"]
      }
    ]
  },
  {
    group: "Gestão",
    items: [
      {
        label: "Indicadores",
        href: "/indicadores",
        icon: BarChart3,
        requiredPermissions: ["reports.read"]
      },
      {
        label: "Auditoria",
        href: "/auditoria",
        icon: FileSearch,
        requiredPermissions: ["audit.read"]
      }
    ]
  },
  {
    group: "Configurações",
    items: [
      {
        label: "Sistema",
        href: "/configuracoes",
        icon: Settings2,
        requiredPermissions: ["users.manage", "clinic.manage"]
      }
    ]
  },
  {
    group: "Ajuda",
    items: [{ label: "Guia de uso", href: "/guia", icon: BookOpen }]
  }
];
