"use client";

import { Bell, Loader2, RefreshCw } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useViewportMatch } from "@/lib/use-viewport-match";
import styles from "./app-shell.module.css";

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

const OVERVIEW_TTL_MS = 60_000;

export function NotificationCenter() {
  const router = useRouter();
  const pathname = usePathname();
  const notificationRef = useRef<HTMLDivElement | null>(null);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [overviewLoadedAt, setOverviewLoadedAt] = useState<number | null>(null);
  const isCompactViewport = useViewportMatch(980);

  useEffect(() => {
    setNotificationOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!notificationOpen) {
      return undefined;
    }

    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (!notificationRef.current?.contains(target)) {
        setNotificationOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotificationOpen(false);
      }
    }

    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [notificationOpen]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);

    try {
      const response = await fetch("/api/shell/overview", { cache: "no-store" });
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

  useEffect(() => {
    if (!notificationOpen || !overview) {
      return;
    }

    overview.items.slice(0, 6).forEach((item) => {
      router.prefetch(item.href);
    });
  }, [notificationOpen, overview, router]);

  function handleRouteChange(href: string) {
    setNotificationOpen(false);
    router.push(href);
  }

  const attentionCount = overview?.counts.attentionTotal ?? 0;

  return (
    <div className={styles.iconButtonWrap} ref={notificationRef}>
      <button
        type="button"
        className={cn(styles.topbarIcon, notificationOpen && styles.topbarIconActive)}
        aria-label="Central de alertas"
        aria-expanded={notificationOpen}
        onClick={() => setNotificationOpen((prev) => !prev)}
      >
        <Bell size={16} />
        {attentionCount > 0 ? <span className={styles.iconBadge}>{attentionCount}</span> : null}
      </button>

      {notificationOpen ? (
        <>
          {isCompactViewport ? (
            <button
              type="button"
              className={styles.topbarPanelBackdrop}
              aria-label="Fechar alertas"
              onClick={() => setNotificationOpen(false)}
            />
          ) : null}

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

            {!overviewLoading && !overviewError && (!overview || overview.items.length === 0) ? (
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
                    data-prefetch-href={item.href}
                    onClick={() => handleRouteChange(item.href)}
                  >
                    <span className={styles.notificationTitle}>{item.title}</span>
                    <span className={styles.notificationDescription}>{item.description}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
