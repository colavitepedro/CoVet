import { beforeEach, describe, expect, it, vi } from "vitest";

const mockState = vi.hoisted(() => ({
  cookieStore: {
    get: vi.fn(),
    set: vi.fn()
  },
  cookies: vi.fn(),
  createServerClient: vi.fn(),
  getSupabaseUrl: vi.fn(),
  getSupabaseAnonKey: vi.fn()
}));

mockState.cookies.mockImplementation(() => mockState.cookieStore);

vi.mock("next/headers", () => ({
  cookies: mockState.cookies
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: mockState.createServerClient
}));

vi.mock("@/lib/supabase/env", () => ({
  getSupabaseUrl: mockState.getSupabaseUrl,
  getSupabaseAnonKey: mockState.getSupabaseAnonKey
}));

describe("createSupabaseServerClient", () => {
  beforeEach(() => {
    vi.resetModules();
    mockState.cookieStore.get.mockReset();
    mockState.cookieStore.set.mockReset();
    mockState.cookies.mockReset();
    mockState.cookies.mockImplementation(() => mockState.cookieStore);
    mockState.createServerClient.mockReset();
    mockState.getSupabaseUrl.mockReset();
    mockState.getSupabaseAnonKey.mockReset();
    mockState.getSupabaseUrl.mockReturnValue("https://clinic.supabase.test");
    mockState.getSupabaseAnonKey.mockReturnValue("anon-key");
  });

  it("builds server client with env values and cookie adapters", async () => {
    const client = { auth: { getUser: vi.fn() } };
    mockState.createServerClient.mockReturnValue(client);
    mockState.cookieStore.get.mockReturnValue({ value: "token-123" });

    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    const result = createSupabaseServerClient();

    expect(result).toBe(client);
    expect(mockState.createServerClient).toHaveBeenCalledTimes(1);
    expect(mockState.createServerClient).toHaveBeenCalledWith(
      "https://clinic.supabase.test",
      "anon-key",
      expect.any(Object)
    );

    const options = mockState.createServerClient.mock.calls[0]?.[2] as {
      cookies: {
        get: (name: string) => string | undefined;
        set: (name: string, value: string, options: Record<string, unknown>) => void;
        remove: (name: string, options: Record<string, unknown>) => void;
      };
    };

    expect(options.cookies.get("sb-access-token")).toBe("token-123");

    options.cookies.set("sb-access-token", "abc", { path: "/" });
    expect(mockState.cookieStore.set).toHaveBeenCalledWith({
      name: "sb-access-token",
      value: "abc",
      path: "/"
    });

    options.cookies.remove("sb-refresh-token", { path: "/" });
    expect(mockState.cookieStore.set).toHaveBeenCalledWith({
      name: "sb-refresh-token",
      value: "",
      path: "/"
    });
  });

  it("does not throw when cookie store is read-only", async () => {
    mockState.createServerClient.mockReturnValue({});
    mockState.cookieStore.set.mockImplementation(() => {
      throw new Error("read only");
    });

    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    createSupabaseServerClient();

    const options = mockState.createServerClient.mock.calls[0]?.[2] as {
      cookies: {
        set: (name: string, value: string, options: Record<string, unknown>) => void;
        remove: (name: string, options: Record<string, unknown>) => void;
      };
    };

    expect(() => options.cookies.set("token", "abc", { path: "/" })).not.toThrow();
    expect(() => options.cookies.remove("token", { path: "/" })).not.toThrow();
  });
});
