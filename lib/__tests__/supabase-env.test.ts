import { afterEach, describe, expect, it } from "vitest";
import {
  getOptionalSupabaseEnv,
  getSupabaseAnonKey,
  getSupabaseUrl
} from "@/lib/supabase/env";

const ORIGINAL_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ORIGINAL_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function setEnv(url?: string, anonKey?: string) {
  if (typeof url === "undefined") {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_URL = url;
  }

  if (typeof anonKey === "undefined") {
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
  }
}

describe("supabase env helpers", () => {
  afterEach(() => {
    if (typeof ORIGINAL_URL === "undefined") {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = ORIGINAL_URL;
    }

    if (typeof ORIGINAL_ANON_KEY === "undefined") {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ORIGINAL_ANON_KEY;
    }
  });

  it("returns required values when variables exist", () => {
    setEnv("https://clinic.supabase.test", "anon-key");

    expect(getSupabaseUrl()).toBe("https://clinic.supabase.test");
    expect(getSupabaseAnonKey()).toBe("anon-key");
  });

  it("throws when required variables are missing", () => {
    setEnv(undefined, "anon-key");
    expect(() => getSupabaseUrl()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);

    setEnv("https://clinic.supabase.test", undefined);
    expect(() => getSupabaseAnonKey()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);
  });

  it("returns optional env only when both values are present", () => {
    setEnv("https://clinic.supabase.test", "anon-key");
    expect(getOptionalSupabaseEnv()).toEqual({
      url: "https://clinic.supabase.test",
      anonKey: "anon-key"
    });

    setEnv("https://clinic.supabase.test", undefined);
    expect(getOptionalSupabaseEnv()).toBeNull();

    setEnv(undefined, "anon-key");
    expect(getOptionalSupabaseEnv()).toBeNull();
  });
});
