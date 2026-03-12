"use client";

import Link from "next/link";
import { LoaderCircle, Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CoVetMark } from "@/components/brand/covet-logo";
import { cn } from "@/lib/cn";
import styles from "./app-shell.module.css";

interface ClinicOption {
  value: string;
  label: string;
}

interface AppShellFrameProps {
  children: React.ReactNode;
  clinicName: string;
  roleName: string;
  clinicOptions: ClinicOption[];
  activeClinicId: string;
  topbarCenter: React.ReactNode;
  topbarRight: React.ReactNode;
  sidebar: React.ReactNode;
  performance?: React.ReactNode;
}

function isActiveNavItem(pathname: string, href: string) {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
}

export function AppShellFrame({
  children,
  clinicName,
  roleName,
  clinicOptions,
  activeClinicId,
  topbarCenter,
  topbarRight,
  sidebar,
  performance
}: AppShellFrameProps) {
  const router = useRouter();
  const pathname = usePathname();
  const sidebarRef = useRef<HTMLElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switchingClinic, setSwitchingClinic] = useState(false);

  useEffect(() => {
    setMobileOpen(false);

    const navLinks = sidebarRef.current?.querySelectorAll<HTMLElement>("[data-nav-href]") ?? [];
    navLinks.forEach((link) => {
      const href = link.dataset.navHref ?? "";
      if (isActiveNavItem(pathname, href)) {
        link.dataset.active = "true";
      } else {
        delete link.dataset.active;
      }
    });
  }, [pathname]);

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
      {performance}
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
          <Link
            href="/dashboard"
            className={styles.brandHome}
            aria-label="Abrir a página inicial do CoVet"
            data-prefetch-href="/dashboard"
          >
            <CoVetMark width={32} height={32} />
          </Link>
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
                  {switchingClinic ? <LoaderCircle size={15} className={styles.spin} /> : null}
                </span>
              </label>
            ) : null}
          </div>
          <span className={styles.rolePill}>{roleName}</span>
        </div>

        {topbarCenter}

        <div className={styles.topbarRight}>{topbarRight}</div>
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
        ref={sidebarRef}
        className={cn(
          styles.sidebar,
          collapsed && styles.sidebarCollapsed,
          mobileOpen && styles.sidebarOpenMobile
        )}
      >
        {sidebar}
      </aside>

      <main className={cn(styles.main, collapsed && styles.mainCollapsed)}>
        <div className={styles.mainInner}>{children}</div>
      </main>
    </div>
  );
}
