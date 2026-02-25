"use client";

import { cn } from "@/lib/cn";

export interface TabOption {
  value: string;
  label: string;
}

interface TabsProps {
  value: string;
  options: TabOption[];
  onChange: (value: string) => void;
  className?: string;
}

export function Tabs({ value, options, onChange, className }: TabsProps) {
  return (
    <div className={cn("ui-tabs", className)} role="tablist" aria-label="Abas">
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          className={cn("ui-tab", option.value === value && "active")}
          role="tab"
          aria-selected={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
