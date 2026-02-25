import { InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  id: string;
}

export function Input({ label, className, id, ...props }: InputProps) {
  return (
    <label htmlFor={id} className="ui-input-wrap">
      {label ? <span className="ui-label">{label}</span> : null}
      <input id={id} className={cn("ui-input", className)} {...props} />
    </label>
  );
}
