"use client";

import Link from "next/link";
import { LoaderCircle, Menu, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CoVetMark } from "@/components/brand/covet-logo";
import { cn } from "@/lib/cn";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useViewportMatch } from "@/lib/use-viewport-match";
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
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [switchingClinic, setSwitchingClinic] = useState(false);
  const isMobileShell = useViewportMatch(980);
  const shouldRenderSidebar = !isMobileShell || mobileOpen;

  useBodyScrollLock(mobileOpen || mobileSearchOpen);

  useEffect(() => {
    setMobileOpen(false);
    setMobileSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const navLinks = sidebarRef.current?.querySelectorAll<HTMLElement>("[data-nav-href]") ?? [];
    navLinks.forEach((link) => {
      const href = link.dataset.navHref ?? "";
      if (isActiveNavItem(pathname, href)) {
        link.dataset.active = "true";
      } else {
        delete link.dataset.active;
      }
    });
  }, [isMobileShell, mobileOpen, pathname]);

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
    if (isMobileShell) {
      setMobileOpen((prev) => !prev);
      setMobileSearchOpen(false);
      return;
    }

    setCollapsed((prev) => !prev);
  }

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setMobileSearchOpen(false);
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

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

        {!isMobileShell ? <div className={styles.topbarCenterDesktop}>{topbarCenter}</div> : null}

        {isMobileShell ? (
          <button
            type="button"
            className={styles.topbarIcon}
            aria-label={mobileSearchOpen ? "Fechar busca" : "Abrir busca"}
            aria-expanded={mobileSearchOpen}
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
              setMobileOpen(false);
            }}
          >
            {mobileSearchOpen ? <X size={16} /> : <Search size={16} />}
          </button>
        ) : null}

        <div className={styles.topbarRight}>{topbarRight}</div>
      </header>

      {mobileSearchOpen ? (
        <div className={styles.mobileSearchSurface}>
          <div className={styles.mobileSearchInner}>{topbarCenter}</div>
        </div>
      ) : null}

      {mobileOpen || mobileSearchOpen ? (
        <button
          type="button"
          aria-label="Fechar menu"
          className={styles.mobileBackdrop}
          onClick={() => {
            setMobileOpen(false);
            setMobileSearchOpen(false);
          }}
        />
      ) : null}

      {shouldRenderSidebar ? (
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
      ) : null}

      <main className={cn(styles.main, collapsed && styles.mainCollapsed)}>
        <div className={styles.mainInner}>{children}</div>
      </main>
    </div>
  );
}
