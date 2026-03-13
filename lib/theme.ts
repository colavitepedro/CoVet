export const THEME_STORAGE_KEY = "covet.theme.v1";
const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const THEME_IDS = ["oceano", "esmeralda", "terracota", "grafite", "lagoa"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export interface ThemeOption {
  id: ThemeId;
  label: string;
  description: string;
  swatches: readonly [string, string, string];
  variables: Record<string, string>;
}

export const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: "oceano",
    label: "Oceano",
    description: "Azul clinico classico com alto contraste.",
    swatches: ["#125fc8", "#0f4b97", "#e7f0ff"],
    variables: {
      "--color-primary": "#125fc8",
      "--color-primary-strong": "#0a4da8",
      "--color-primary-hover": "#0f56b8",
      "--color-primary-soft": "#e7f0ff",
      "--theme-primary-shadow": "rgba(10, 75, 165, 0.24)",
      "--theme-focus-ring": "rgba(32, 106, 206, 0.16)",
      "--brand-topbar-start": "#1458b8",
      "--brand-topbar-end": "#0f4b97",
      "--brand-sidebar-start": "#0f2b50",
      "--brand-sidebar-end": "#0b2342",
      "--brand-menu-active-start": "#226fdb",
      "--brand-menu-active-end": "#185ebc",
      "--brand-bg-orb-1": "rgba(33, 112, 214, 0.16)",
      "--brand-bg-orb-2": "rgba(62, 151, 255, 0.12)",
      "--brand-bg-orb-3": "rgba(24, 121, 212, 0.08)"
    }
  },
  {
    id: "esmeralda",
    label: "Esmeralda",
    description: "Verde moderno para um visual acolhedor.",
    swatches: ["#0f8e67", "#0a7253", "#def7ef"],
    variables: {
      "--color-primary": "#0f8e67",
      "--color-primary-strong": "#0a7253",
      "--color-primary-hover": "#0c7f5c",
      "--color-primary-soft": "#def7ef",
      "--theme-primary-shadow": "rgba(9, 110, 79, 0.26)",
      "--theme-focus-ring": "rgba(24, 150, 109, 0.18)",
      "--brand-topbar-start": "#137f61",
      "--brand-topbar-end": "#0d664f",
      "--brand-sidebar-start": "#113b34",
      "--brand-sidebar-end": "#0d2f2a",
      "--brand-menu-active-start": "#18a479",
      "--brand-menu-active-end": "#0f8a66",
      "--brand-bg-orb-1": "rgba(24, 146, 108, 0.16)",
      "--brand-bg-orb-2": "rgba(77, 194, 156, 0.12)",
      "--brand-bg-orb-3": "rgba(20, 132, 103, 0.1)"
    }
  },
  {
    id: "terracota",
    label: "Terracota",
    description: "Tom quente e sofisticado para destaque comercial.",
    swatches: ["#c45a22", "#a64719", "#ffe9dc"],
    variables: {
      "--color-primary": "#c45a22",
      "--color-primary-strong": "#a64719",
      "--color-primary-hover": "#b2501e",
      "--color-primary-soft": "#ffe9dc",
      "--theme-primary-shadow": "rgba(152, 64, 22, 0.28)",
      "--theme-focus-ring": "rgba(196, 90, 34, 0.2)",
      "--brand-topbar-start": "#b7501e",
      "--brand-topbar-end": "#8f3f17",
      "--brand-sidebar-start": "#4c2618",
      "--brand-sidebar-end": "#3f1f14",
      "--brand-menu-active-start": "#ce6730",
      "--brand-menu-active-end": "#ad4a1c",
      "--brand-bg-orb-1": "rgba(212, 112, 59, 0.16)",
      "--brand-bg-orb-2": "rgba(255, 172, 120, 0.12)",
      "--brand-bg-orb-3": "rgba(194, 88, 33, 0.1)"
    }
  },
  {
    id: "grafite",
    label: "Grafite",
    description: "Identidade neutra com acento institucional.",
    swatches: ["#2c5a8e", "#23456d", "#e5eef8"],
    variables: {
      "--color-primary": "#2c5a8e",
      "--color-primary-strong": "#23456d",
      "--color-primary-hover": "#28527f",
      "--color-primary-soft": "#e5eef8",
      "--theme-primary-shadow": "rgba(35, 69, 109, 0.24)",
      "--theme-focus-ring": "rgba(44, 90, 142, 0.18)",
      "--brand-topbar-start": "#36547a",
      "--brand-topbar-end": "#293f5d",
      "--brand-sidebar-start": "#202d3f",
      "--brand-sidebar-end": "#182231",
      "--brand-menu-active-start": "#3a648f",
      "--brand-menu-active-end": "#2b4d73",
      "--brand-bg-orb-1": "rgba(78, 119, 165, 0.16)",
      "--brand-bg-orb-2": "rgba(136, 171, 212, 0.12)",
      "--brand-bg-orb-3": "rgba(66, 103, 146, 0.1)"
    }
  },
  {
    id: "lagoa",
    label: "Lagoa",
    description: "Ciano vibrante para uma identidade mais tecnologica.",
    swatches: ["#0b8aad", "#086f8f", "#dff5fb"],
    variables: {
      "--color-primary": "#0b8aad",
      "--color-primary-strong": "#086f8f",
      "--color-primary-hover": "#097c9b",
      "--color-primary-soft": "#dff5fb",
      "--theme-primary-shadow": "rgba(6, 102, 131, 0.25)",
      "--theme-focus-ring": "rgba(11, 138, 173, 0.18)",
      "--brand-topbar-start": "#0d7f9f",
      "--brand-topbar-end": "#0a6580",
      "--brand-sidebar-start": "#113445",
      "--brand-sidebar-end": "#0d2836",
      "--brand-menu-active-start": "#1495b8",
      "--brand-menu-active-end": "#0a7e9f",
      "--brand-bg-orb-1": "rgba(24, 151, 184, 0.16)",
      "--brand-bg-orb-2": "rgba(108, 211, 237, 0.12)",
      "--brand-bg-orb-3": "rgba(20, 134, 165, 0.1)"
    }
  }
];

export const DEFAULT_THEME_ID: ThemeId = "oceano";

const THEMES_BY_ID = new Map<ThemeId, ThemeOption>(
  THEME_OPTIONS.map((theme) => [theme.id, theme] as const)
);

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

function browserRoot(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.documentElement;
}

function writeThemeCookie(themeId: ThemeId) {
  if (typeof document === "undefined") return;

  try {
    document.cookie = `${THEME_STORAGE_KEY}=${encodeURIComponent(themeId)}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; samesite=lax`;
  } catch {
    // Ignore cookie write failures when the browser blocks persistence.
  }
}

export function resolveThemeId(themeId: string | null | undefined): ThemeId {
  const normalized = (themeId ?? "").trim().toLowerCase();
  if (THEME_IDS.includes(normalized as ThemeId)) {
    return normalized as ThemeId;
  }
  return DEFAULT_THEME_ID;
}

export function getThemeOption(themeId: string | null | undefined): ThemeOption {
  const resolved = resolveThemeId(themeId);
  return THEMES_BY_ID.get(resolved) ?? THEME_OPTIONS[0];
}

export function getThemeStyleVars(themeId: string | null | undefined) {
  return {
    ...getThemeOption(themeId).variables
  } as Record<string, string>;
}

export function buildThemeBootstrapScript(themeId: string | null | undefined) {
  const theme = getThemeOption(themeId);
  const payload = JSON.stringify({
    id: theme.id,
    variables: theme.variables,
    storageKey: THEME_STORAGE_KEY,
    cookieMaxAge: THEME_COOKIE_MAX_AGE
  });

  return `(()=>{const theme=${payload};const root=document.documentElement;for(const [property,value] of Object.entries(theme.variables)){root.style.setProperty(property,value);}root.setAttribute("data-theme",theme.id);try{window.localStorage.setItem(theme.storageKey,theme.id);}catch{}try{document.cookie=\`${THEME_STORAGE_KEY}=\${encodeURIComponent(theme.id)}; path=/; max-age=\${theme.cookieMaxAge}; samesite=lax\`;}catch{}})();`;
}

export function readThemeFromStorage(storage: StorageLike | null = browserStorage()) {
  if (!storage) return null;
  try {
    return resolveThemeId(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveThemeToStorage(
  themeId: ThemeId,
  storage: StorageLike | null = browserStorage()
) {
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore write failures when browser blocks storage.
  }

  writeThemeCookie(themeId);
}

export function applyTheme(
  themeId: string | null | undefined,
  rootElement: HTMLElement | null = browserRoot()
) {
  const theme = getThemeOption(themeId);

  if (rootElement) {
    Object.entries(theme.variables).forEach(([property, value]) => {
      rootElement.style.setProperty(property, value);
    });
    rootElement.setAttribute("data-theme", theme.id);
  }

  return theme.id;
}

export function initializeTheme() {
  const stored = readThemeFromStorage();
  const appliedTheme = applyTheme(stored ?? DEFAULT_THEME_ID);
  saveThemeToStorage(appliedTheme);
  return appliedTheme;
}
