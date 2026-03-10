import { beforeEach, describe, expect, it, vi } from "vitest";

const mockState = vi.hoisted(() => ({
  createBrowserClient: vi.fn(),
  getOptionalSupabaseEnv: vi.fn()
}));

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: mockState.createBrowserClient
}));

vi.mock("@/lib/supabase/env", () => ({
  getOptionalSupabaseEnv: mockState.getOptionalSupabaseEnv
}));

describe("createSupabaseBrowserClient", () => {
  beforeEach(() => {
    vi.resetModules();
    mockState.createBrowserClient.mockReset();
    mockState.getOptionalSupabaseEnv.mockReset();
  });

  it("returns null when env is missing", async () => {
    mockState.getOptionalSupabaseEnv.mockReturnValue(null);

    const { createSupabaseBrowserClient } = await import("@/lib/supabase/browser");
    expect(createSupabaseBrowserClient()).toBeNull();
    expect(mockState.createBrowserClient).not.toHaveBeenCalled();
  });

  it("creates the browser client once and reuses it", async () => {
    const client = { auth: { signOut: vi.fn() } };
    mockState.getOptionalSupabaseEnv.mockReturnValue({
      url: "https://clinic.supabase.test",
      anonKey: "anon-key"
    });
    mockState.createBrowserClient.mockReturnValue(client);

    const { createSupabaseBrowserClient } = await import("@/lib/supabase/browser");

    const first = createSupabaseBrowserClient();
    const second = createSupabaseBrowserClient();

    expect(first).toBe(client);
    expect(second).toBe(client);
    expect(mockState.createBrowserClient).toHaveBeenCalledTimes(1);
    expect(mockState.createBrowserClient).toHaveBeenCalledWith(
      "https://clinic.supabase.test",
      "anon-key"
    );
  });
});
