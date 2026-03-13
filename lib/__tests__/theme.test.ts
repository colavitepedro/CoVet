import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  applyTheme,
  getThemeOption,
  initializeTheme,
  readThemeFromStorage,
  resolveThemeId,
  saveThemeToStorage
} from "@/lib/theme";

describe("theme helpers", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.cookie = `${THEME_STORAGE_KEY}=; path=/; max-age=0; samesite=lax`;
    document.documentElement.removeAttribute("data-theme");
  });

  it("resolves theme id with normalization and fallback", () => {
    expect(resolveThemeId("  LAGOA ")).toBe("lagoa");
    expect(resolveThemeId("invalid-theme")).toBe(DEFAULT_THEME_ID);
    expect(resolveThemeId(null)).toBe(DEFAULT_THEME_ID);
  });

  it("returns a valid theme option even when id is invalid", () => {
    const option = getThemeOption("unknown");
    expect(option.id).toBe(DEFAULT_THEME_ID);
    expect(option.variables["--color-primary"]).toBeTruthy();
  });

  it("reads and normalizes theme from storage", () => {
    const storage = {
      getItem: vi.fn(() => "  ESMERALDA "),
      setItem: vi.fn()
    };

    expect(readThemeFromStorage(storage)).toBe("esmeralda");
  });

  it("returns null when storage read throws", () => {
    const storage = {
      getItem: vi.fn(() => {
        throw new Error("blocked");
      }),
      setItem: vi.fn()
    };

    expect(readThemeFromStorage(storage)).toBeNull();
  });

  it("saves selected theme to storage and ignores write errors", () => {
    const writeOkStorage = {
      getItem: vi.fn(),
      setItem: vi.fn()
    };

    saveThemeToStorage("terracota", writeOkStorage);
    expect(writeOkStorage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, "terracota");
    expect(document.cookie).toContain(`${THEME_STORAGE_KEY}=terracota`);

    const writeFailStorage = {
      getItem: vi.fn(),
      setItem: vi.fn(() => {
        throw new Error("blocked");
      })
    };

    expect(() => saveThemeToStorage("oceano", writeFailStorage)).not.toThrow();
  });

  it("applies css variables and data-theme on provided root element", () => {
    const root = document.createElement("div");
    const applied = applyTheme("esmeralda", root);

    expect(applied).toBe("esmeralda");
    expect(root.getAttribute("data-theme")).toBe("esmeralda");
    expect(root.style.getPropertyValue("--color-primary")).toBe("#0f8e67");
  });

  it("initializes theme using browser storage and document root", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "grafite");

    const applied = initializeTheme();

    expect(applied).toBe("grafite");
    expect(document.documentElement.getAttribute("data-theme")).toBe("grafite");
    expect(
      document.documentElement.style.getPropertyValue("--brand-topbar-start")
    ).toBeTruthy();
  });
});
