"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { ReactNode, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { useViewportMatch } from "@/lib/use-viewport-match";

interface MobilePageActionsProps {
  primaryAction: ReactNode;
  secondaryActions?: ReactNode[];
  visibleBelow?: number;
  reserveSpace?: boolean;
  className?: string;
}

export function MobilePageActions({
  primaryAction,
  secondaryActions = [],
  visibleBelow = 760,
  reserveSpace = true,
  className
}: MobilePageActionsProps) {
  const isVisible = useViewportMatch(visibleBelow);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!reserveSpace || !isVisible) return;

    const root = document.documentElement;
    root.classList.toggle("has-mobile-page-actions", !collapsed);
    root.classList.toggle("has-mobile-page-actions-collapsed", collapsed);

    return () => {
      root.classList.remove("has-mobile-page-actions");
      root.classList.remove("has-mobile-page-actions-collapsed");
    };
  }, [collapsed, isVisible, reserveSpace]);

  useEffect(() => {
    if (isVisible) return;
    setCollapsed(false);
  }, [isVisible]);

  if (!isVisible) {
    return null;
  }

  const trimmedSecondaryActions = secondaryActions.slice(0, 2);

  return (
    <div className={cn("ui-mobile-page-actions", collapsed && "is-collapsed", className)}>
      {collapsed ? (
        <div className="ui-mobile-page-actions-collapsed">
          <button
            type="button"
            className="ui-mobile-page-actions-toggle ui-mobile-page-actions-toggle-collapsed"
            aria-label="Mostrar ações rápidas"
            aria-expanded="false"
            onClick={() => setCollapsed(false)}
          >
            <ChevronUp size={16} />
            <span>Mostrar ações</span>
          </button>
        </div>
      ) : (
        <div className="ui-mobile-page-actions-bar">
          <div className="ui-mobile-page-actions-head">
            <span>Ações rápidas</span>
            <button
              type="button"
              className="ui-mobile-page-actions-toggle"
              aria-label="Ocultar ações rápidas"
              aria-expanded="true"
              onClick={() => setCollapsed(true)}
            >
              <ChevronDown size={16} />
            </button>
          </div>
          {trimmedSecondaryActions.length > 0 ? (
            <div className="ui-mobile-page-actions-secondary">{trimmedSecondaryActions}</div>
          ) : null}
          <div className="ui-mobile-page-actions-primary">{primaryAction}</div>
        </div>
      )}
    </div>
  );
}
