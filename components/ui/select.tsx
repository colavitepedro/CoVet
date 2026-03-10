import { CircleHelp } from "lucide-react";
import { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Tooltip } from "./tooltip";

interface Option {
  value: string;
  label: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label?: string;
  helpText?: string;
  options: Option[];
}

export function Select({
  id,
  label,
  helpText,
  options,
  className,
  ...props
}: SelectProps) {
  return (
    <label htmlFor={id} className="ui-input-wrap">
      {label ? (
        <span className="ui-label-row">
          <span className="ui-label">{label}</span>
          {helpText ? (
            <Tooltip content={helpText}>
              <button
                type="button"
                className="ui-label-help-button"
                aria-label={`Ajuda: ${label}`}
              >
                <CircleHelp size={12} />
              </button>
            </Tooltip>
          ) : null}
        </span>
      ) : null}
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
