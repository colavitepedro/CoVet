"use client";

import { type CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

interface DropdownItem {
  id: string;
  label: string;
  onSelect: () => void | Promise<void>;
}

interface DropdownProps {
  trigger: ReactNode;
  items: DropdownItem[];
  align?: "left" | "right";
  className?: string;
}

export function Dropdown({
  trigger,
  items,
  align = "right",
  className
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | undefined>(undefined);

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const triggerElement = triggerRef.current;
      if (!triggerElement || typeof window === "undefined") return;

      const viewportPadding = 8;
      const triggerRect = triggerElement.getBoundingClientRect();
      const menuWidth = Math.max(menuRef.current?.offsetWidth ?? 0, 220);
      const menuHeight = menuRef.current?.offsetHeight ?? 0;
      const top = Math.min(
        triggerRect.bottom + 10,
        window.innerHeight - viewportPadding - Math.max(menuHeight, 0)
      );

      const requestedLeft =
        align === "left" ? triggerRect.left : triggerRect.right - menuWidth;
      const left = Math.max(
        viewportPadding,
        Math.min(requestedLeft, window.innerWidth - viewportPadding - menuWidth)
      );

      setMenuStyle({
        position: "fixed",
        top: `${Math.max(viewportPadding, top)}px`,
        left: `${left}px`,
        minWidth: `${menuWidth}px`
      });
    }

    updatePosition();

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [align, open]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      const clickedTrigger = ref.current?.contains(target);
      const clickedMenu = menuRef.current?.contains(target);

      if (!clickedTrigger && !clickedMenu) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <div ref={ref} className={cn("ui-dropdown", className)}>
      <button
        ref={triggerRef}
        type="button"
        className="ui-dropdown-trigger"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {trigger}
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div ref={menuRef} className="ui-dropdown-menu" style={menuStyle} role="menu">
              {items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="ui-dropdown-item"
                  onClick={() => {
                    void item.onSelect();
                    setOpen(false);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
