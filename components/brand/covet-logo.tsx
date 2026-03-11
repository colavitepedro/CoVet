import { type SVGProps } from "react";
import { cn } from "@/lib/cn";
import styles from "./covet-logo.module.css";

type CoVetLogoTone = "dark" | "light";
type CoVetLogoSize = "sm" | "md" | "lg";

interface CoVetMarkProps extends SVGProps<SVGSVGElement> {
  title?: string;
}

interface CoVetLogoProps {
  className?: string;
  iconOnly?: boolean;
  size?: CoVetLogoSize;
  tone?: CoVetLogoTone;
}

const markSizeMap: Record<CoVetLogoSize, number> = {
  sm: 32,
  md: 40,
  lg: 48
};

export function CoVetMark({ className, title, ...props }: CoVetMarkProps) {
  const labelled = Boolean(title);

  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={labelled ? "img" : undefined}
      aria-hidden={labelled ? undefined : true}
      aria-label={labelled ? title : undefined}
      className={className}
      {...props}
    >
      <rect
        x="6"
        y="6"
        width="44"
        height="44"
        rx="14"
        stroke="currentColor"
        strokeWidth="4"
      />
      <circle cx="18.5" cy="20" r="3.25" fill="currentColor" />
      <circle cx="28" cy="16.5" r="3.25" fill="currentColor" />
      <circle cx="37.5" cy="20" r="3.25" fill="currentColor" />
      <path
        d="M19.4 31.2C19.4 26.64 23.25 23.1 28 23.1C32.75 23.1 36.6 26.64 36.6 31.2C36.6 35.06 33.47 38 28 38C22.53 38 19.4 35.06 19.4 31.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CoVetLogo({
  className,
  iconOnly = false,
  size = "md",
  tone = "dark"
}: CoVetLogoProps) {
  const markSize = markSizeMap[size];

  return (
    <span
      className={cn(
        styles.root,
        styles[`size${size.charAt(0).toUpperCase()}${size.slice(1)}`],
        tone === "light" ? styles.toneLight : styles.toneDark,
        iconOnly && styles.iconOnly,
        className
      )}
    >
      <CoVetMark className={styles.mark} width={markSize} height={markSize} />
      <span className={styles.wordmark}>CoVet</span>
    </span>
  );
}
