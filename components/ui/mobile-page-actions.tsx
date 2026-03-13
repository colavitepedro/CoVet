"use client";

import { ReactNode } from "react";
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

  if (!isVisible) {
    return null;
  }

  const trimmedSecondaryActions = secondaryActions.slice(0, 2);

  return (
    <>
      {reserveSpace ? <div className="ui-mobile-page-actions-spacer" aria-hidden="true" /> : null}
      <div className={cn("ui-mobile-page-actions", className)}>
        <div className="ui-mobile-page-actions-bar">
          {trimmedSecondaryActions.length > 0 ? (
            <div className="ui-mobile-page-actions-secondary">{trimmedSecondaryActions}</div>
          ) : null}
          <div className="ui-mobile-page-actions-primary">{primaryAction}</div>
        </div>
      </div>
    </>
  );
}
