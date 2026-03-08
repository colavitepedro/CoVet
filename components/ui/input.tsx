import { CircleHelp } from "lucide-react";
import { ChangeEvent, InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { applyInputMask, InputMask, maskAutoComplete, maskInputMode, maskMaxLength, maskPlaceholder } from "@/lib/input-mask";
import { Tooltip } from "./tooltip";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helpText?: string;
  id: string;
  mask?: InputMask;
}

export function Input({ label, helpText, className, id, mask, onChange, inputMode, maxLength, placeholder, ...props }: InputProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    if (mask) {
      const maskedValue = applyInputMask(mask, event.currentTarget.value);
      if (maskedValue !== event.currentTarget.value) {
        event.currentTarget.value = maskedValue;
      }
    }

    onChange?.(event);
  }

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
      <input
        id={id}
        className={cn("ui-input", className)}
        onChange={handleChange}
        autoComplete={props.autoComplete ?? (mask ? maskAutoComplete(mask) : undefined)}
        inputMode={inputMode ?? (mask ? maskInputMode(mask) : undefined)}
        maxLength={maxLength ?? (mask ? maskMaxLength(mask) : undefined)}
        placeholder={placeholder ?? (mask ? maskPlaceholder(mask) : undefined)}
        {...props}
      />
    </label>
  );
}
