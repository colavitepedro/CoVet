"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarClock,
  ChevronDown,
  Loader2,
  Menu,
  PawPrint,
  ReceiptText,
  RefreshCw,
  Scissors,
  Search,
  Users2,
  Zap
} from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { CoVetMark } from "@/components/brand/covet-logo";
import { cn } from "@/lib/cn";
import { Dropdown } from "@/components/ui/dropdown";
import { applyTheme, saveThemeToStorage } from "@/lib/theme";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { ActiveClinicOption } from "@/lib/active-clinic";
import type { LucideIcon } from "lucide-react";
import styles from "./app-shell.module.css";
import { navGroups } from "./navigation";

interface AppShellProps {
  children: ReactNode;
  clinicName: string;
  userEmail: string;
  userDisplayName: string;
  permissions: string[];
  roleName: string;
  initialThemeId: string;
  memberships: ActiveClinicOption[];
  activeClinicId: string;
}

interface SearchItem {
  id: string;
  type: "customer" | "pet" | "appointment" | "quote";
  title: string;
  subtitle: string;
  meta?: string | null;
  href: string;
}

interface SearchSection {
  key: string;
  label: string;
  items: SearchItem[];
}

interface SearchResponse {
  query: string;
  sections: SearchSection[];
}

interface OverviewItem {
  id: string;
  title: string;
  description: string;
  href: string;
  tone: "neutral" | "warning" | "danger";
}

interface OverviewResponse {
  counts: {
    pendingInvites: number;
    failedNotifications: number;
    queuedNotifications: number;
    attentionTotal: number;
  };
  items: OverviewItem[];
}

interface QuickAction {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
}

const SEARCH_CACHE_LIMIT = 12;
const OVERVIEW_TTL_MS = 60_000;

function buildInitials(value: string) {
  const normalized = value.includes("@") ? value.split("@")[0] ?? "U" : value;
  const compact = normalized.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();
  return compact || "US";
}

function searchTypeLabel(type: SearchItem["type"]) {
  if (type === "customer") return "Cliente";
  if (type === "pet") return "Pet";
  if (type === "appointment") return "Agenda";
  return "Orçamento";
}

export function AppShell({
  children,
  clinicName,
  userEmail,
  userDisplayName,
  permissions,
  roleName,
  initialThemeId,
  memberships,
  activeClinicId
}: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const initials = useMemo(
    () => buildInitials(userDisplayName || userEmail),
    [userDisplayName, userEmail]
  );

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switchingClinic, setSwitchingClinic] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchSections, setSearchSections] = useState<SearchSection[]>([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [overviewLoadedAt, setOverviewLoadedAt] = useState<number | null>(null);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);

  const deferredSearchQuery = useDeferredValue(searchQuery.trim());
  const searchRef = useRef<HTMLDivElement | null>(null);
  const notificationRef = useRef<HTMLDivElement | null>(null);
  const quickActionsRef = useRef<HTMLDivElement | null>(null);
  const searchCacheRef = useRef(new Map<string, SearchSection[]>());

  const visibleNavGroups = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            if (!item.requiredPermissions || item.requiredPermissions.length === 0) {
              return true;
            }
            return item.requiredPermissions.some((permission) => permissions.includes(permission));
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

  const userMenuItems = useMemo(
    () => [
      {
        id: "perfil",
        label: "Meu perfil",
        onSelect: () => {
          router.push("/meu-perfil");
        }
      },
      {
        id: "seguranca",
        label: "Segurança",
        onSelect: () => {
          router.push("/meu-perfil#seguranca");
        }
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

  const quickActions = useMemo(() => {
    const items: QuickAction[] = [];

    if (permissions.includes("agenda.write")) {
      items.push({
        id: "agenda",
        label: "Novo agendamento",
        description: "Abrir a agenda já no fluxo de criação.",
        href: "/agenda?novo=1",
        icon: CalendarClock
      });
      items.push({
        id: "grooming",
        label: "Novo banho e tosa",
        description: "Criar um atendimento de banho e tosa com data e horário.",
        href: "/banho-e-tosa?novo=1",
        icon: Scissors
      });
    }

    if (permissions.includes("customers.write")) {
      items.push({
        id: "customer",
        label: "Clientes",
        description: "Abrir a carteira de clientes para cadastrar ou editar.",
        href: "/clientes",
        icon: Users2
      });
    }

    if (permissions.includes("pets.write")) {
      items.push({
        id: "pet",
        label: "Pets",
        description: "Abrir o cadastro de pets e vínculos com tutor.",
        href: "/pets",
        icon: PawPrint
      });
    }

    if (permissions.includes("quotes.write")) {
      items.push({
        id: "quote",
        label: "Novo orçamento",
        description: "Ir direto para a aba de criação de rascunho.",
        href: "/orcamentos?tab=criar",
        icon: ReceiptText
      });
    }

    return items;
  }, [permissions]);

  const firstSearchResult = useMemo(
    () => searchSections.flatMap((section) => section.items)[0] ?? null,
    [searchSections]
  );

  const attentionCount = overview?.counts.attentionTotal ?? 0;
  const searchPanelVisible =
    searchOpen &&
    (searchQuery.trim().length > 0 || searchLoading || Boolean(searchError) || searchSections.length > 0);

  const cacheSearchSections = useCallback((query: string, sections: SearchSection[]) => {
    searchCacheRef.current.set(query, sections);

    if (searchCacheRef.current.size <= SEARCH_CACHE_LIMIT) {
      return;
    }

    const oldestKey = searchCacheRef.current.keys().next().value;
    if (oldestKey) {
      searchCacheRef.current.delete(oldestKey);
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
    setNotificationOpen(false);
    setQuickActionsOpen(false);
  }, [pathname]);

  useEffect(() => {
    const appliedTheme = applyTheme(initialThemeId);
    saveThemeToStorage(appliedTheme);
  }, [initialThemeId]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      const insideSearch = searchRef.current?.contains(target);
      const insideNotification = notificationRef.current?.contains(target);
      const insideQuickActions = quickActionsRef.current?.contains(target);

      if (!insideSearch && !insideNotification && !insideQuickActions) {
        setSearchOpen(false);
        setNotificationOpen(false);
        setQuickActionsOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSearchOpen(false);
        setNotificationOpen(false);
        setQuickActionsOpen(false);
      }
    }

    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    if (deferredSearchQuery.length < 3) {
      setSearchLoading(false);
      setSearchError(null);
      setSearchSections([]);
      return;
    }

    const cachedSections = searchCacheRef.current.get(deferredSearchQuery);
    if (cachedSections) {
      setSearchLoading(false);
      setSearchError(null);
      setSearchSections(cachedSections);
      return;
    }

    const controller = new AbortController();
    setSearchLoading(true);
    setSearchError(null);

    void fetch(`/api/shell/search?q=${encodeURIComponent(deferredSearchQuery)}`, {
      signal: controller.signal,
      cache: "no-store"
    })
      .then(async (response) => {
        const result = (await response.json().catch(() => null)) as SearchResponse | null;
        if (!response.ok) {
          throw new Error("Não foi possível consultar a busca global.");
        }

        const nextSections = result?.sections ?? [];
        cacheSearchSections(deferredSearchQuery, nextSections);
        setSearchSections(nextSections);
        setSearchLoading(false);
      })
      .catch((error) => {
        if (controller.signal.aborted) {
          return;
        }

        setSearchSections([]);
        setSearchLoading(false);
        setSearchError(error instanceof Error ? error.message : "Falha ao buscar.");
      });

    return () => controller.abort();
  }, [cacheSearchSections, deferredSearchQuery]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);

    try {
      const response = await fetch("/api/shell/overview", {
        cache: "no-store"
      });
      const result = (await response.json().catch(() => null)) as OverviewResponse | null;

      if (!response.ok) {
        throw new Error("Não foi possível carregar a central.");
      }

      setOverview(result);
      setOverviewLoadedAt(Date.now());
    } catch (error) {
      setOverviewError(error instanceof Error ? error.message : "Falha ao carregar alertas.");
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    const shouldRefreshOverview =
      !overviewLoadedAt || Date.now() - overviewLoadedAt > OVERVIEW_TTL_MS;

    if (notificationOpen && !overviewLoading && (!overview || shouldRefreshOverview)) {
      void loadOverview();
    }
  }, [loadOverview, notificationOpen, overview, overviewLoadedAt, overviewLoading]);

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

  function closePanels() {
    setSearchOpen(false);
    setNotificationOpen(false);
    setQuickActionsOpen(false);
  }

  function handleRouteChange(href: string) {
    closePanels();
    router.push(href);
  }

  function handleSearchSubmit(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || !firstSearchResult) {
      return;
    }

    event.preventDefault();
    handleRouteChange(firstSearchResult.href);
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
          <Link href="/dashboard" className={styles.brandHome} aria-label="Abrir a página inicial do CoVet">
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
                  {switchingClinic ? <Loader2 size={14} className={styles.spin} /> : null}
                </span>
              </label>
            ) : null}
          </div>
          <span className={styles.rolePill}>{roleName}</span>
        </div>

        <div className={styles.topbarCenter} ref={searchRef}>
          <label className={styles.searchWrap} htmlFor="global-search">
            <Search size={16} className={styles.searchIcon} />
            <input
              id="global-search"
              className={styles.searchInput}
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setSearchOpen(true);
                setNotificationOpen(false);
                setQuickActionsOpen(false);
              }}
              onFocus={() => {
                setSearchOpen(true);
                setNotificationOpen(false);
                setQuickActionsOpen(false);
              }}
              onKeyDown={handleSearchSubmit}
              placeholder="Buscar clientes, pets, agenda ou orçamentos"
            />
          </label>

          {searchPanelVisible ? (
            <div className={styles.panelSurface}>
              <div className={styles.panelHeader}>
                <strong>Busca global</strong>
                <span>Digite pelo menos 3 caracteres</span>
              </div>

              {searchLoading ? (
                <div className={styles.panelEmpty}>
                  <Loader2 size={16} className={styles.spin} />
                  <span>Buscando resultados...</span>
                </div>
              ) : null}

              {!searchLoading && !searchError && deferredSearchQuery.length > 0 && deferredSearchQuery.length < 3 ? (
                <div className={styles.panelEmpty}>
                  <span>Continue digitando para buscar com pelo menos 3 caracteres.</span>
                </div>
              ) : null}

              {!searchLoading && searchError ? (
                <div className={styles.panelEmpty}>
                  <span>{searchError}</span>
                </div>
              ) : null}

              {!searchLoading &&
              !searchError &&
              deferredSearchQuery.length >= 3 &&
              searchSections.length === 0 ? (
                <div className={styles.panelEmpty}>
                  <span>Nenhum resultado encontrado para este termo.</span>
                </div>
              ) : null}

              {!searchLoading &&
                !searchError &&
                searchSections.map((section) => (
                  <section key={section.key} className={styles.searchSection}>
                    <div className={styles.sectionLabel}>{section.label}</div>
                    <div className={styles.searchList}>
                      {section.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={styles.searchResult}
                          onClick={() => handleRouteChange(item.href)}
                        >
                          <div className={styles.searchResultMain}>
                            <span className={styles.searchResultTitle}>{item.title}</span>
                            <span className={styles.searchResultSubtitle}>{item.subtitle}</span>
                            {item.meta ? (
                              <span className={styles.searchResultMeta}>{item.meta}</span>
                            ) : null}
                          </div>
                          <span className={styles.searchTypeTag}>{searchTypeLabel(item.type)}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
            </div>
          ) : null}
        </div>

        <div className={styles.topbarRight}>
          <div className={styles.iconButtonWrap} ref={notificationRef}>
            <button
              type="button"
              className={cn(styles.topbarIcon, notificationOpen && styles.topbarIconActive)}
              aria-label="Central de alertas"
              aria-expanded={notificationOpen}
              onClick={() => {
                setNotificationOpen((prev) => !prev);
                setSearchOpen(false);
                setQuickActionsOpen(false);
              }}
            >
              <Bell size={16} />
              {attentionCount > 0 ? (
                <span className={styles.iconBadge}>{attentionCount}</span>
              ) : null}
            </button>

            {notificationOpen ? (
              <div className={styles.panelSurface}>
                <div className={styles.panelHeader}>
                  <div>
                    <strong>Central de alertas</strong>
                    <span>Convites, falhas de envio e fila operacional.</span>
                  </div>
                  <button
                    type="button"
                    className={styles.panelRefreshButton}
                    onClick={() => void loadOverview()}
                    aria-label="Atualizar alertas"
                  >
                    {overviewLoading ? (
                      <Loader2 size={15} className={styles.spin} />
                    ) : (
                      <RefreshCw size={15} />
                    )}
                  </button>
                </div>

                <div className={styles.summaryGrid}>
                  <div className={styles.summaryCard}>
                    <span className={styles.summaryValue}>{overview?.counts.pendingInvites ?? 0}</span>
                    <span className={styles.summaryLabel}>Convites pendentes</span>
                  </div>
                  <div className={styles.summaryCard}>
                    <span className={styles.summaryValue}>{overview?.counts.failedNotifications ?? 0}</span>
                    <span className={styles.summaryLabel}>Falhas de envio</span>
                  </div>
                  <div className={styles.summaryCard}>
                    <span className={styles.summaryValue}>{overview?.counts.queuedNotifications ?? 0}</span>
                    <span className={styles.summaryLabel}>Mensagens na fila</span>
                  </div>
                </div>

                {overviewLoading ? (
                  <div className={styles.panelEmpty}>
                    <Loader2 size={16} className={styles.spin} />
                    <span>Carregando alertas...</span>
                  </div>
                ) : null}

                {!overviewLoading && overviewError ? (
                  <div className={styles.panelEmpty}>
                    <span>{overviewError}</span>
                  </div>
                ) : null}

                {!overviewLoading &&
                !overviewError &&
                (!overview || overview.items.length === 0) ? (
                  <div className={styles.panelEmpty}>
                    <span>Sem pendências abertas no momento.</span>
                  </div>
                ) : null}

                {!overviewLoading && !overviewError && overview ? (
                  <div className={styles.notificationList}>
                    {overview.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={cn(
                          styles.notificationItem,
                          item.tone === "danger" && styles.notificationItemDanger,
                          item.tone === "warning" && styles.notificationItemWarning
                        )}
                        onClick={() => handleRouteChange(item.href)}
                      >
                        <span className={styles.notificationTitle}>{item.title}</span>
                        <span className={styles.notificationDescription}>{item.description}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className={styles.iconButtonWrap} ref={quickActionsRef}>
            <button
              type="button"
              className={cn(styles.topbarIcon, quickActionsOpen && styles.topbarIconActive)}
              aria-label="Ações rápidas"
              aria-expanded={quickActionsOpen}
              onClick={() => {
                setQuickActionsOpen((prev) => !prev);
                setSearchOpen(false);
                setNotificationOpen(false);
              }}
            >
              <Zap size={16} />
            </button>

            {quickActionsOpen ? (
              <div className={styles.panelSurface}>
                <div className={styles.panelHeader}>
                  <strong>Ações rápidas</strong>
                  <span>Atalhos para os fluxos mais usados.</span>
                </div>

                <div className={styles.quickActionsGrid}>
                  {quickActions.length > 0 ? (
                    quickActions.map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          className={styles.quickActionButton}
                          onClick={() => handleRouteChange(action.href)}
                        >
                          <span className={styles.quickActionIcon}>
                            <Icon size={16} />
                          </span>
                          <span className={styles.quickActionTitle}>{action.label}</span>
                          <span className={styles.quickActionDescription}>{action.description}</span>
                        </button>
                      );
                    })
                  ) : (
                    <div className={styles.panelEmpty}>
                      <span>Não há ações rápidas liberadas para o seu perfil.</span>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>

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
            <p className={cn(styles.groupLabel, collapsed && styles.menuTextHidden)}>{group.group}</p>
            <nav className={styles.menuList} aria-label={group.group}>
              {group.items.map((item) => {
                const active =
                  pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(styles.menuLink, active && styles.menuLinkActive)}
                  >
                    <Icon size={18} />
                    <span className={cn(collapsed && styles.menuTextHidden)}>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </aside>

      <main className={cn(styles.main, collapsed && styles.mainCollapsed)}>
        <div className={styles.mainInner}>{children}</div>
      </main>
    </div>
  );
}
