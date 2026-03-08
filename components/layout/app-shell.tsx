"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, ChevronDown, Loader2, Menu, Search, Zap } from "lucide-react";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { Dropdown } from "@/components/ui/dropdown";
import { applyTheme, saveThemeToStorage } from "@/lib/theme";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { ActiveClinicOption } from "@/lib/active-clinic";
import styles from "./app-shell.module.css";
import { navGroups } from "./navigation";

interface AppShellProps {
  children: ReactNode;
  clinicName: string;
  userEmail: string;
  permissions: string[];
  roleName: string;
  initialThemeId: string;
  memberships: ActiveClinicOption[];
  activeClinicId: string;
}

function buildInitials(email: string) {
  const value = email.split("@")[0] ?? "U";
  const compact = value.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();
  return compact || "US";
}

export function AppShell({
  children,
  clinicName,
  userEmail,
  permissions,
  roleName,
  initialThemeId,
  memberships,
  activeClinicId
}: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switchingClinic, setSwitchingClinic] = useState(false);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const initials = useMemo(() => buildInitials(userEmail), [userEmail]);
  const visibleNavGroups = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            if (!item.requiredPermissions || item.requiredPermissions.length === 0) {
              return true;
            }
            return item.requiredPermissions.some((permission) =>
              permissions.includes(permission)
            );
          })
        }))
        .filter((group) => group.items.length > 0),
    [permissions]
  );
  const clinicOptions = useMemo(
    () =>
      memberships.map((membership) => ({
        value: membership.clinicId,
        label: `${membership.clinicName} · ${membership.roleName}`
      })),
    [memberships]
  );

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const appliedTheme = applyTheme(initialThemeId);
    saveThemeToStorage(appliedTheme);
  }, [initialThemeId]);

  const userMenuItems = useMemo(
    () => [
      { id: "perfil", label: "Meu perfil", onSelect: () => undefined },
      {
        id: "preferencias",
        label: "Preferências",
        onSelect: () => undefined
      },
      {
        id: "sair",
        label: "Sair",
        onSelect: async () => {
          if (supabase) {
            await supabase.auth.signOut();
          }
          router.push("/login");
          router.refresh();
        }
      }
    ],
    [router, supabase]
  );

  async function handleClinicChange(nextClinicId: string) {
    if (!nextClinicId || nextClinicId === activeClinicId) return;
    setSwitchingClinic(true);

    try {
      const response = await fetch("/api/active-clinic", {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({ clinicId: nextClinicId })
      });

      if (!response.ok) {
        throw new Error("Falha ao alternar clínica");
      }

      router.refresh();
    } catch {
      setSwitchingClinic(false);
      return;
    }

    setSwitchingClinic(false);
  }

  function handleToggleMenu() {
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 980px)").matches) {
      setMobileOpen((prev) => !prev);
      return;
    }
    setCollapsed((prev) => !prev);
  }

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <button
            type="button"
            className={styles.menuButton}
            onClick={handleToggleMenu}
            aria-label="Alternar menu lateral"
          >
            <Menu size={18} />
          </button>
          <div className={styles.clinicStack}>
            <span className={styles.clinicName}>{clinicName}</span>
            {clinicOptions.length > 1 ? (
              <label className={styles.clinicSwitcherWrap}>
                <span className={styles.clinicSwitcherLabel}>Clínica ativa</span>
                <span className={styles.clinicSwitcherField}>
                  <select
                    className={styles.clinicSwitcher}
                    value={activeClinicId}
                    onChange={(event) => void handleClinicChange(event.target.value)}
                    disabled={switchingClinic}
                    aria-label="Selecionar clínica ativa"
                  >
                    {clinicOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {switchingClinic ? <Loader2 size={14} className={styles.spin} /> : null}
                </span>
              </label>
            ) : null}
          </div>
          <span className={styles.rolePill}>{roleName}</span>
        </div>

        <div className={styles.topbarCenter}>
          <label className={styles.searchWrap} htmlFor="global-search">
            <Search size={16} className={styles.searchIcon} />
            <input
              id="global-search"
              className={styles.searchInput}
              placeholder="Buscar clientes, pets, atendimentos ou pedidos"
            />
          </label>
        </div>

        <div className={styles.topbarRight}>
          <button type="button" className={styles.topbarIcon} aria-label="Notificações">
            <Bell size={16} />
          </button>
          <button type="button" className={styles.topbarIcon} aria-label="Atalhos rápidos">
            <Zap size={16} />
          </button>
          <Dropdown
            trigger={
              <span className={styles.avatarButton}>
                {initials} <ChevronDown size={15} />
              </span>
            }
            items={userMenuItems}
          />
        </div>
      </header>

      {mobileOpen ? (
        <button
          type="button"
          aria-label="Fechar menu"
          className={styles.mobileBackdrop}
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          styles.sidebar,
          collapsed && styles.sidebarCollapsed,
          mobileOpen && styles.sidebarOpenMobile
        )}
      >
        {visibleNavGroups.map((group) => (
          <div key={group.group}>
            <p className={cn(styles.groupLabel, collapsed && styles.menuTextHidden)}>
              {group.group}
            </p>
            <nav className={styles.menuList} aria-label={group.group}>
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(styles.menuLink, active && styles.menuLinkActive)}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon size={16} />
                    <span className={cn(collapsed && styles.menuTextHidden)}>
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </aside>

      <main className={cn(styles.main, collapsed && styles.mainCollapsed)}>{children}</main>
    </div>
  );
}
