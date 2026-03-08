import { afterEach, describe, expect, it, vi } from "vitest";
import { buildBrowserAppUrl, buildRequestAppUrl, getConfiguredAppOrigin } from "@/lib/app-url";

describe("app-url", () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.APP_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
    vi.unstubAllGlobals();
  });

  it("prefers configured public app origin", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://covet.example.com";

    expect(getConfiguredAppOrigin()).toBe("https://covet.example.com");
    expect(buildBrowserAppUrl("/login?invite=123")).toBe(
      "https://covet.example.com/login?invite=123"
    );
  });

  it("falls back to forwarded headers on server requests", () => {
    const request = new Request("http://127.0.0.1:3000/api/test", {
      headers: {
        "x-forwarded-host": "app.covet.com.br",
        "x-forwarded-proto": "https"
      }
    });

    expect(buildRequestAppUrl("/login?mode=recovery", request)).toBe(
      "https://app.covet.com.br/login?mode=recovery"
    );
  });
});
