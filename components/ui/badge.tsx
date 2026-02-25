import { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type BadgeVariant = "blue" | "green" | "orange" | "red" | "gray";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = "gray", className, ...props }: BadgeProps) {
  return <span className={cn("ui-badge", variant, className)} {...props} />;
}
