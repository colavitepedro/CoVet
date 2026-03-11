import { getSupabaseUrl } from "./env";

const SUPABASE_COOKIE_BASE64_PREFIX = "base64-";
const SUPABASE_AUTH_COOKIE_SUFFIXES = ["", "-code-verifier", "-user"] as const;

interface CookieRecordLike {
  name: string;
  value: string;
}

type SessionCookieState = "missing" | "valid" | "double-stringified" | "invalid" | "unknown";

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(`${normalized}${padding}`);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function decodeSupabaseCookiePayload(value: string) {
  if (!value.startsWith(SUPABASE_COOKIE_BASE64_PREFIX)) {
    return value;
  }

  try {
    return decodeBase64Url(value.slice(SUPABASE_COOKIE_BASE64_PREFIX.length));
  } catch {
    return value;
  }
}

function isSupabaseSessionPayload(value: unknown): value is { access_token: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "access_token" in value &&
    typeof (value as { access_token?: unknown }).access_token === "string"
  );
}

function matchesCookieKey(name: string, key: string) {
  return name === key || name.startsWith(`${key}.`);
}

function combineCookieChunks(cookies: readonly CookieRecordLike[], key: string) {
  const exactCookie = cookies.find((cookie) => cookie.name === key && cookie.value);
  if (exactCookie) {
    return exactCookie.value;
  }

  let combined = "";
  let found = false;

  for (let index = 0; ; index += 1) {
    const chunk = cookies.find((cookie) => cookie.name === `${key}.${index}` && cookie.value);
    if (!chunk) {
      break;
    }

    combined += chunk.value;
    found = true;
  }

  return found ? combined : null;
}

export function getSupabaseAuthStorageKey(supabaseUrl = getSupabaseUrl()) {
  const url = new URL(supabaseUrl);
  return `sb-${url.hostname.split(".")[0]}-auth-token`;
}

export function listSupabaseAuthCookieNames(
  cookies: readonly CookieRecordLike[],
  storageKey = getSupabaseAuthStorageKey()
) {
  const relatedKeys = SUPABASE_AUTH_COOKIE_SUFFIXES.map((suffix) => `${storageKey}${suffix}`);

  return cookies
    .map((cookie) => cookie.name)
    .filter((name, index, names) => {
      if (names.indexOf(name) !== index) {
        return false;
      }

      return relatedKeys.some((key) => matchesCookieKey(name, key));
    });
}

export function readSupabaseSessionStorageValue(
  cookies: readonly CookieRecordLike[],
  storageKey = getSupabaseAuthStorageKey()
) {
  const rawValue = combineCookieChunks(cookies, storageKey);

  if (!rawValue) {
    return null;
  }

  return decodeSupabaseCookiePayload(rawValue);
}

export function resolveSupabaseSessionCookieState(
  cookies: readonly CookieRecordLike[],
  storageKey = getSupabaseAuthStorageKey()
): SessionCookieState {
  const storedValue = readSupabaseSessionStorageValue(cookies, storageKey);

  if (!storedValue) {
    return "missing";
  }

  try {
    const parsed = JSON.parse(storedValue);

    if (isSupabaseSessionPayload(parsed)) {
      return "valid";
    }

    if (typeof parsed === "string") {
      try {
        const nestedParsed = JSON.parse(parsed);
        return isSupabaseSessionPayload(nestedParsed) ? "double-stringified" : "invalid";
      } catch {
        return "invalid";
      }
    }

    return "invalid";
  } catch {
    if (storedValue.includes('"access_token"') || storedValue.includes('"refresh_token"')) {
      return "invalid";
    }

    return "unknown";
  }
}

export function hasRecoverableSupabaseSessionCookieError(
  cookies: readonly CookieRecordLike[],
  storageKey = getSupabaseAuthStorageKey()
) {
  const state = resolveSupabaseSessionCookieState(cookies, storageKey);
  return state === "double-stringified" || state === "invalid";
}
