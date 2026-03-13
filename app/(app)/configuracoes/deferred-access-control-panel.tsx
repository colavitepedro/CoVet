"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { RouteLoading } from "@/components/layout/route-loading";

interface DeferredAccessControlPanelProps {
  clinicId: string;
  currentUserId: string;
  permissions: string[];
}

const AccessControlPanel = dynamic(
  () => import("./access-control-panel").then((module) => module.AccessControlPanel),
  {
    loading: () => (
      <RouteLoading
        title="Permissões e convites"
        description="Preparando a gestão de acessos da clínica."
        summaryCards={2}
        rows={4}
      />
    )
  }
);

function scheduleIdleActivation(callback: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  if ("requestIdleCallback" in window && typeof window.requestIdleCallback === "function") {
    const idleId = window.requestIdleCallback(callback, { timeout: 1500 });
    return () => window.cancelIdleCallback(idleId);
  }

  const timeoutId = window.setTimeout(callback, 420);
  return () => window.clearTimeout(timeoutId);
}

export function DeferredAccessControlPanel(props: DeferredAccessControlPanelProps) {
  const [isReady, setIsReady] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isReady) {
      return undefined;
    }

    let activated = false;
    const activate = () => {
      if (activated) return;
      activated = true;
      setIsReady(true);
    };

    const cancelIdleActivation = scheduleIdleActivation(activate);

    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
      return cancelIdleActivation;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          activate();
        }
      },
      { rootMargin: "280px 0px" }
    );

    if (hostRef.current) {
      observer.observe(hostRef.current);
    }

    return () => {
      cancelIdleActivation();
      observer.disconnect();
    };
  }, [isReady]);

  return (
    <div ref={hostRef}>
      {isReady ? (
        <AccessControlPanel {...props} />
      ) : (
        <RouteLoading
          title="Permissões e convites"
          description="Preparando a gestão de acessos da clínica."
          summaryCards={2}
          rows={4}
        />
      )}
    </div>
  );
}
