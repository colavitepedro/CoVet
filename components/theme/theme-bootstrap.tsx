"use client";

import { useEffect } from "react";
import { initializeTheme } from "@/lib/theme";

export function ThemeBootstrap() {
  useEffect(() => {
    initializeTheme();
  }, []);

  return null;
}
