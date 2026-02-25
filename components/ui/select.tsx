import { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface Option {
  value: string;
  label: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label?: string;
  options: Option[];
}

export function Select({ id, label, options, className, ...props }: SelectProps) {
  return (
    <label htmlFor={id} className="ui-input-wrap">
      {label ? <span className="ui-label">{label}</span> : null}
      <select id={id} className={cn("ui-select", className)} {...props}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
