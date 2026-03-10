import { CircleHelp } from "lucide-react";
import { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Tooltip } from "./tooltip";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label?: string;
  helpText?: string;
}

export function Textarea({ id, label, helpText, className, ...props }: TextareaProps) {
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
      <textarea id={id} className={cn("ui-textarea", className)} {...props} />
    </label>
  );
}
