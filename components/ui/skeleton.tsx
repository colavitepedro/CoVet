import { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  width?: number | string;
  height?: number | string;
}

export function Skeleton({
  width = "100%",
  height = 16,
  className,
  style,
  ...props
}: SkeletonProps) {
  return (
    <div
      className={cn("ui-skeleton", className)}
      style={{ width, height, ...style }}
      {...props}
    />
  );
}
