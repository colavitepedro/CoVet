"use client";

import { CircleHelp, Eye, EyeOff } from "lucide-react";
import { ChangeEvent, InputHTMLAttributes, useState } from "react";
import { cn } from "@/lib/cn";
import { applyInputMask, InputMask, maskAutoComplete, maskInputMode, maskMaxLength, maskPlaceholder } from "@/lib/input-mask";
import { Tooltip } from "./tooltip";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helpText?: string;
  id: string;
  mask?: InputMask;
  allowPasswordToggle?: boolean;
}

export function Input({
  label,
  helpText,
  className,
  id,
  mask,
  onChange,
  inputMode,
  maxLength,
  placeholder,
  type,
  allowPasswordToggle = false,
  ...props
}: InputProps) {
  const [passwordVisible, setPasswordVisible] = useState(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    if (mask) {
      const maskedValue = applyInputMask(mask, event.currentTarget.value);
      if (maskedValue !== event.currentTarget.value) {
        event.currentTarget.value = maskedValue;
      }
    }

    onChange?.(event);
  }

  const canTogglePassword = allowPasswordToggle && type === "password";
  const resolvedType = canTogglePassword ? (passwordVisible ? "text" : "password") : type;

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
      <span className="ui-input-control">
        <input
          id={id}
          type={resolvedType}
          className={cn("ui-input", canTogglePassword && "ui-input-with-trailing-action", className)}
          onChange={handleChange}
          autoComplete={props.autoComplete ?? (mask ? maskAutoComplete(mask) : undefined)}
          inputMode={inputMode ?? (mask ? maskInputMode(mask) : undefined)}
          maxLength={maxLength ?? (mask ? maskMaxLength(mask) : undefined)}
          placeholder={placeholder ?? (mask ? maskPlaceholder(mask) : undefined)}
          {...props}
        />
        {canTogglePassword ? (
          <button
            type="button"
            className="ui-input-trailing-button"
            aria-label={passwordVisible ? "Ocultar senha" : "Mostrar senha"}
            onClick={() => setPasswordVisible((current) => !current)}
          >
            {passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        ) : null}
      </span>
    </label>
  );
}
