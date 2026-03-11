import { describe, expect, it } from "vitest";
import {
  hasRecoverableSupabaseSessionCookieError,
  listSupabaseAuthCookieNames,
  readSupabaseSessionStorageValue,
  resolveSupabaseSessionCookieState
} from "@/lib/supabase/auth-cookies";

const storageKey = "sb-project-auth-token";

describe("supabase auth cookies", () => {
  it("recognizes a valid session payload", () => {
    const cookies = [
      {
        name: storageKey,
        value: JSON.stringify({
          access_token: "token-123",
          refresh_token: "refresh-123"
        })
      }
    ];

    expect(resolveSupabaseSessionCookieState(cookies, storageKey)).toBe("valid");
    expect(hasRecoverableSupabaseSessionCookieError(cookies, storageKey)).toBe(false);
  });

  it("detects a double-stringified session payload", () => {
    const cookies = [
      {
        name: storageKey,
        value: JSON.stringify(
          JSON.stringify({
            access_token: "token-123",
            refresh_token: "refresh-123"
          })
        )
      }
    ];

    expect(readSupabaseSessionStorageValue(cookies, storageKey)).toBe(
      JSON.stringify(
        JSON.stringify({
          access_token: "token-123",
          refresh_token: "refresh-123"
        })
      )
    );
    expect(resolveSupabaseSessionCookieState(cookies, storageKey)).toBe("double-stringified");
    expect(hasRecoverableSupabaseSessionCookieError(cookies, storageKey)).toBe(true);
  });

  it("detects truncated or stale chunked session cookies", () => {
    const cookies = [
      {
        name: `${storageKey}.0`,
        value: '{"access_token":"token-123",'
      },
      {
        name: `${storageKey}.1`,
        value: '"refresh_token":"refresh-123"'
      }
    ];

    expect(resolveSupabaseSessionCookieState(cookies, storageKey)).toBe("invalid");
    expect(hasRecoverableSupabaseSessionCookieError(cookies, storageKey)).toBe(true);
  });

  it("lists only auth-related cookie names for the storage key", () => {
    const cookies = [
      { name: storageKey, value: "session" },
      { name: `${storageKey}.0`, value: "chunk" },
      { name: `${storageKey}-code-verifier`, value: "code" },
      { name: `${storageKey}-user.0`, value: "user-chunk" },
      { name: "theme", value: "oceano" }
    ];

    expect(listSupabaseAuthCookieNames(cookies, storageKey)).toEqual([
      storageKey,
      `${storageKey}.0`,
      `${storageKey}-code-verifier`,
      `${storageKey}-user.0`
    ]);
  });
});
