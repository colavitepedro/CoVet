import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { buildSecurityHeaders, resolveRequestId } from "@/lib/security/http";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";

export async function updateSession(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  requestHeaders.set("x-request-id", requestId);

  const securityHeaders = buildSecurityHeaders(requestId);

  function withSecurityHeaders(response: NextResponse) {
    Object.entries(securityHeaders).forEach(([key, value]) => {
      response.headers.set(key, value);
    });
    return response;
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

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      get(name: string) {
        return request.cookies.get(name)?.value;
      },
      set(name: string, value: string, options: CookieOptions) {
        request.cookies.set({
          name,
          value,
          ...options
        });
        response = createResponseWithRequestHeaders();
        response.cookies.set({
          name,
          value,
          ...options
        });
      },
      remove(name: string, options: CookieOptions) {
        request.cookies.set({
          name,
          value: "",
          ...options
        });
        response = createResponseWithRequestHeaders();
        response.cookies.set({
          name,
          value: "",
          ...options
        });
      }
    }
  });

  await supabase.auth.getUser();

  return response;
}
