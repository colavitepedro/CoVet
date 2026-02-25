"use client";

import { ReactNode } from "react";
import { Button } from "./button";

interface DrawerProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
}

export function Drawer({ open, title, children, onClose }: DrawerProps) {
  if (!open) return null;

  return (
    <div className="ui-drawer-overlay" role="dialog" aria-modal="true">
      <aside className="ui-drawer-panel">
        <div className="ui-drawer-head">
          <h3>{title}</h3>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Fechar
          </Button>
        </div>
        <div className="ui-drawer-body">{children}</div>
      </aside>
    </div>
  );
}
