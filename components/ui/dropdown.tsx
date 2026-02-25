"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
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

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (!ref.current) return;
      if (!ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    window.addEventListener("mousedown", handleOutsideClick);
    return () => window.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  return (
    <div ref={ref} className={cn("ui-dropdown", className)}>
      <button
        type="button"
        className="ui-dropdown-trigger"
        onClick={() => setOpen((prev) => !prev)}
      >
        {trigger}
      </button>
      {open ? (
        <div
          className="ui-dropdown-menu"
          style={align === "left" ? { right: "auto", left: 0 } : undefined}
          role="menu"
        >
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
        </div>
      ) : null}
    </div>
  );
}
