function normalizePath(path: string) {
  if (!path) {
    return "/";
  }

  return path.startsWith("/") ? path : `/${path}`;
}

function normalizeOrigin(value: string | null | undefined) {
  const normalized = value?.trim();
  if (!normalized) {
    return null;
  }

  if (/^https?:\/\//i.test(normalized)) {
    return normalized.replace(/\/+$/, "");
  }

  return `https://${normalized.replace(/\/+$/, "")}`;
}

export function getConfiguredAppOrigin() {
  return (
    normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL) ??
    normalizeOrigin(process.env.APP_URL) ??
    normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ??
    normalizeOrigin(process.env.VERCEL_URL)
  );
}

export function buildBrowserAppUrl(path: string) {
  const normalizedPath = normalizePath(path);
  const configuredOrigin = getConfiguredAppOrigin();

  if (configuredOrigin) {
    return `${configuredOrigin}${normalizedPath}`;
  }

  if (typeof window !== "undefined") {
    return `${window.location.origin}${normalizedPath}`;
  }

  return normalizedPath;
}

export function buildRequestAppUrl(path: string, request: Request) {
  const normalizedPath = normalizePath(path);
  const configuredOrigin = getConfiguredAppOrigin();

  if (configuredOrigin) {
    return `${configuredOrigin}${normalizedPath}`;
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.trim() ?? "https";
  const host = forwardedHost || request.headers.get("host")?.trim();

  if (host) {
    return `${forwardedProto}://${host}${normalizedPath}`;
  }

  return new URL(normalizedPath, request.url).toString();
}
