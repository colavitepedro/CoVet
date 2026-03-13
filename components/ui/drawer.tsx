"use client";

import { ReactNode, useEffect } from "react";
import { cn } from "@/lib/cn";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useViewportMatch } from "@/lib/use-viewport-match";
import { Button } from "./button";

interface DrawerProps {
  open: boolean;
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  panelClassName?: string;
  bodyClassName?: string;
  side?: "left" | "right";
  mobilePresentation?: "side" | "sheet";
}

export function Drawer({
  open,
  title,
  subtitle,
  children,
  onClose,
  footer,
  panelClassName,
  bodyClassName,
  side = "right",
  mobilePresentation = "side"
}: DrawerProps) {
  const isMobile = useViewportMatch(760);
  useBodyScrollLock(open);

  useEffect(() => {
    function onEsc(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    if (!open) {
      return undefined;
    }

    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="ui-drawer-overlay"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        className={cn(
          "ui-drawer-panel",
          side === "left" && "ui-drawer-panel-left",
          isMobile && mobilePresentation === "sheet" && "ui-drawer-panel-sheet",
          panelClassName
        )}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="ui-drawer-head">
          <div className="ui-drawer-head-copy">
            <h3>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Fechar
          </Button>
        </div>
        <div className={cn("ui-drawer-body", bodyClassName)}>{children}</div>
        {footer ? <div className="ui-drawer-footer">{footer}</div> : null}
      </aside>
    </div>
  );
}
