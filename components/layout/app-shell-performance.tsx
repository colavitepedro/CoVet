"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";

interface AppShellPerformanceProps {
  routes: string[];
}

const IDLE_TIMEOUT_MS = 1_200;
const PREFETCH_STAGGER_MS = 90;
const INITIAL_PREFETCH_LIMIT = 10;

let warmedShellModules = false;

function scheduleIdleTask(task: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const browserWindow = window;

  if (
    "requestIdleCallback" in browserWindow &&
    typeof browserWindow.requestIdleCallback === "function"
  ) {
    const idleId = browserWindow.requestIdleCallback(() => task(), {
      timeout: IDLE_TIMEOUT_MS
    });

    return () => browserWindow.cancelIdleCallback(idleId);
  }

  const timeoutId = globalThis.setTimeout(task, 220);
  return () => globalThis.clearTimeout(timeoutId);
}

function shouldReduceBackgroundWork() {
  if (typeof navigator === "undefined") {
    return false;
  }

  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection as
    | { saveData?: boolean; effectiveType?: string }
    | undefined;

  return (
    connection?.saveData === true ||
    connection?.effectiveType === "slow-2g" ||
    connection?.effectiveType === "2g" ||
    connection?.effectiveType === "3g"
  );
}

export function AppShellPerformance({ routes }: AppShellPerformanceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const prefetchedRoutesRef = useRef<Set<string>>(new Set());

  const orderedRoutes = useMemo(
    () => Array.from(new Set(routes.filter((route) => route.trim().length > 0))),
    [routes]
  );

  const prefetchRoute = useCallback(
    (href: string | null | undefined) => {
      if (!href) return;
      if (prefetchedRoutesRef.current.has(href)) return;

      prefetchedRoutesRef.current.add(href);

      try {
        router.prefetch(href);
      } catch {
        prefetchedRoutesRef.current.delete(href);
      }
    },
    [router]
  );

  useEffect(() => {
    if (shouldReduceBackgroundWork()) {
      return undefined;
    }

    const timeoutIds: Array<ReturnType<typeof globalThis.setTimeout>> = [];
    const cancelIdleTask = scheduleIdleTask(() => {
      orderedRoutes
        .filter((href) => href !== pathname)
        .slice(0, INITIAL_PREFETCH_LIMIT)
        .forEach((href, index) => {
          const timeoutId = globalThis.setTimeout(
            () => prefetchRoute(href),
            index * PREFETCH_STAGGER_MS
          );
          timeoutIds.push(timeoutId);
        });
    });

    return () => {
      cancelIdleTask();
      timeoutIds.forEach((timeoutId) => globalThis.clearTimeout(timeoutId));
    };
  }, [orderedRoutes, pathname, prefetchRoute]);

  useEffect(() => {
    if (warmedShellModules || shouldReduceBackgroundWork()) {
      return;
    }

    const cancelIdleTask = scheduleIdleTask(() => {
      warmedShellModules = true;
      void Promise.allSettled([
        import("./global-search"),
        import("./notification-center"),
        import("./quick-actions-menu"),
        import("./user-account-menu")
      ]);
    });

    return cancelIdleTask;
  }, []);

  useEffect(() => {
    function handleRouteIntent(event: Event) {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }

      const href = target.closest<HTMLElement>("[data-prefetch-href]")?.dataset.prefetchHref;
      if (!href) {
        return;
      }

      prefetchRoute(href);
    }

    document.addEventListener("pointerover", handleRouteIntent, { passive: true });
    document.addEventListener("focusin", handleRouteIntent);

    return () => {
      document.removeEventListener("pointerover", handleRouteIntent);
      document.removeEventListener("focusin", handleRouteIntent);
    };
  }, [prefetchRoute]);

  return null;
}
