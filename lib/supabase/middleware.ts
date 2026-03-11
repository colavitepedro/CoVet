import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { buildSecurityHeaders, resolveRequestId } from "@/lib/security/http";
import {
  getSupabaseAuthStorageKey,
  hasRecoverableSupabaseSessionCookieError,
  listSupabaseAuthCookieNames
} from "./auth-cookies";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";

export async function updateSession(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  requestHeaders.set("x-request-id", requestId);
  const storageKey = getSupabaseAuthStorageKey();

  const securityHeaders = buildSecurityHeaders(requestId);

  function withSecurityHeaders(response: NextResponse) {
    Object.entries(securityHeaders).forEach(([key, value]) => {
      response.headers.set(key, value);
    });
    return response;
  }

  function syncRequestCookieHeader() {
    const cookieHeader = request.cookies
      .getAll()
      .filter((cookie) => cookie.value)
      .map((cookie) => `${cookie.name}=${encodeURIComponent(cookie.value)}`)
      .join("; ");

    if (cookieHeader) {
      requestHeaders.set("cookie", cookieHeader);
      return;
    }

    requestHeaders.delete("cookie");
  }

  let response = withSecurityHeaders(
    NextResponse.next({
      request: {
        headers: requestHeaders
      }
    })
  );

  const createResponseWithRequestHeaders = () =>
    withSecurityHeaders(
      NextResponse.next({
        request: {
          headers: requestHeaders
        }
      })
    );

  function clearInvalidAuthCookies() {
    const cookieNames = listSupabaseAuthCookieNames(request.cookies.getAll(), storageKey);

    if (cookieNames.length === 0) {
      return false;
    }

    cookieNames.forEach((name) => {
      request.cookies.set({
        name,
        value: ""
      });
    });

    syncRequestCookieHeader();
    response = createResponseWithRequestHeaders();

    cookieNames.forEach((name) => {
      response.cookies.set({
        name,
        value: "",
        maxAge: 0,
        path: "/"
      });
    });

    return true;
  }

  if (hasRecoverableSupabaseSessionCookieError(request.cookies.getAll(), storageKey)) {
    clearInvalidAuthCookies();
    return response;
  }

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll().map(({ name, value }) => ({ name, value }));
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set({
            name,
            value,
            ...options
          });
        });

        syncRequestCookieHeader();
        response = createResponseWithRequestHeaders();

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set({
            name,
            value,
            ...options
          });
        });
      }
    }
  });

  try {
    await supabase.auth.getUser();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("Cannot create property 'user' on string") &&
      clearInvalidAuthCookies()
    ) {
      return response;
    }

    throw error;
  }

  return response;
}
