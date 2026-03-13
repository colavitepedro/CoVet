"use client";

import { ReactNode, useEffect } from "react";
import { cn } from "@/lib/cn";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useViewportMatch } from "@/lib/use-viewport-match";
import { Button } from "./button";

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  panelClassName?: string;
  bodyClassName?: string;
  mobilePresentation?: "sheet" | "full-screen";
  mobileFooterSticky?: boolean;
  mobileTitle?: string;
  mobileSubtitle?: string;
}

export function Modal({
  open,
  title,
  subtitle,
  children,
  onClose,
  footer,
  panelClassName,
  bodyClassName,
  mobilePresentation = "sheet",
  mobileFooterSticky = false,
  mobileTitle,
  mobileSubtitle
}: ModalProps) {
  const isMobile = useViewportMatch(640);
  const isFullScreenMobile = isMobile && mobilePresentation === "full-screen";

  useBodyScrollLock(open);

  useEffect(() => {
    function onEsc(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    if (open) {
      window.addEventListener("keydown", onEsc);
    }
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={cn("ui-modal-overlay", isFullScreenMobile && "ui-modal-overlay-mobile")}
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={cn(
          "ui-modal-panel",
          isMobile && "ui-modal-panel-mobile",
          isFullScreenMobile && "ui-modal-panel-full-screen",
          panelClassName
        )}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="ui-modal-header">
          <div className="ui-modal-header-copy">
            <h3>{isMobile && mobileTitle ? mobileTitle : title}</h3>
            {subtitle || mobileSubtitle ? (
              <p>{isMobile && mobileSubtitle ? mobileSubtitle : subtitle}</p>
            ) : null}
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Fechar
          </Button>
        </div>
        <div className={cn("ui-modal-body", bodyClassName)}>{children}</div>
        {footer ? (
          <div className={cn("ui-modal-footer", mobileFooterSticky && "ui-modal-footer-sticky")}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
