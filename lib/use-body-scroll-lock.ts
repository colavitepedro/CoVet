"use client";

import { useEffect } from "react";

const LOCK_ATTRIBUTE = "data-ui-scroll-lock-count";

export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof document === "undefined") {
      return undefined;
    }

    const { body } = document;
    const previousOverflow = body.style.overflow;
    const currentCount = Number(body.getAttribute(LOCK_ATTRIBUTE) ?? "0");
    const nextCount = currentCount + 1;

    body.setAttribute(LOCK_ATTRIBUTE, String(nextCount));
    body.style.overflow = "hidden";

    return () => {
      const latestCount = Number(body.getAttribute(LOCK_ATTRIBUTE) ?? "1");
      const updatedCount = Math.max(0, latestCount - 1);

      if (updatedCount === 0) {
        body.removeAttribute(LOCK_ATTRIBUTE);
        body.style.overflow = previousOverflow;
      } else {
        body.setAttribute(LOCK_ATTRIBUTE, String(updatedCount));
      }
    };
  }, [active]);
}
