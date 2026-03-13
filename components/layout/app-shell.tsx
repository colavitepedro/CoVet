import dynamic from "next/dynamic";
import { Bell, Search, Zap } from "lucide-react";
import type { ActiveClinicOption } from "@/lib/active-clinic";
import { AppShellPerformance } from "./app-shell-performance";
import styles from "./app-shell.module.css";
import { AppShellFrame } from "./app-shell-frame";
import { AppShellNavigation } from "./app-shell-navigation";
import { navGroups } from "./navigation";
import { UserAccountMenu } from "./user-account-menu";

interface AppShellProps {
  children: React.ReactNode;
  clinicName: string;
  userEmail: string;
  userDisplayName: string;
  permissions: string[];
  roleName: string;
  memberships: ActiveClinicOption[];
  activeClinicId: string;
}

const GlobalSearch = dynamic(
  () => import("./global-search").then((module) => module.GlobalSearch),
  {
    loading: () => (
      <div className={styles.topbarCenter}>
        <label className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            placeholder="Buscar clientes, pets, agenda ou orçamentos"
            disabled
          />
        </label>
      </div>
    )
  }
);

const NotificationCenter = dynamic(
  () => import("./notification-center").then((module) => module.NotificationCenter),
  {
    loading: () => (
      <button type="button" className={styles.topbarIcon} aria-label="Carregando alertas" disabled>
        <Bell size={16} />
      </button>
    )
  }
);

const QuickActionsMenu = dynamic(
  () => import("./quick-actions-menu").then((module) => module.QuickActionsMenu),
  {
    loading: () => (
      <button
        type="button"
        className={styles.topbarIcon}
        aria-label="Carregando ações rápidas"
        disabled
      >
        <Zap size={16} />
      </button>
    )
  }
);

function filterNavGroups(permissions: string[]) {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!item.requiredPermissions || item.requiredPermissions.length === 0) {
          return true;
        }

        return item.requiredPermissions.some((permission) => permissions.includes(permission));
      })
    }))
    .filter((group) => group.items.length > 0);
}

export function AppShell({
  children,
  clinicName,
  userEmail,
  userDisplayName,
  permissions,
  roleName,
  memberships,
  activeClinicId
}: AppShellProps) {
  const visibleNavGroups = filterNavGroups(permissions);
  const clinicOptions = memberships.map((membership) => ({
    value: membership.clinicId,
    label: `${membership.clinicName} · ${membership.roleName}`
  }));
  const prefetchRoutes = Array.from(
    new Set([
      "/dashboard",
      "/agenda",
      "/clientes",
      "/orcamentos",
      "/pets",
      "/configuracoes",
      ...visibleNavGroups.flatMap((group) => group.items.map((item) => item.href)),
      ...(permissions.includes("agenda.write") ? ["/agenda?novo=1", "/banho-e-tosa?novo=1"] : []),
      ...(permissions.includes("quotes.write") ? ["/orcamentos?tab=criar"] : []),
      ...(permissions.includes("customers.write") ? ["/clientes"] : []),
      ...(permissions.includes("pets.write") ? ["/pets"] : []),
      "/meu-perfil"
    ])
  );

  return (
    <AppShellFrame
      clinicName={clinicName}
      roleName={roleName}
      clinicOptions={clinicOptions}
      activeClinicId={activeClinicId}
      topbarCenter={<GlobalSearch />}
      topbarRight={
        <>
          <NotificationCenter />
          <QuickActionsMenu permissions={permissions} />
          <UserAccountMenu userEmail={userEmail} userDisplayName={userDisplayName} />
        </>
      }
      sidebar={<AppShellNavigation groups={visibleNavGroups} />}
      performance={<AppShellPerformance routes={prefetchRoutes} />}
    >
      {children}
    </AppShellFrame>
  );
}
