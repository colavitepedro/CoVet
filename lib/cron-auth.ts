function trimSecret(value: string | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export function isAuthorizedCronRequest(request: Request, secretNames: string[] = []) {
  const configuredSecrets = Array.from(
    new Set(
      secretNames
        .map((name) => trimSecret(process.env[name]))
        .filter((value): value is string => Boolean(value))
    )
  );

  if (configuredSecrets.length === 0) {
    return process.env.NODE_ENV !== "production";
  }

  const authorization = request.headers.get("authorization") ?? "";
  return configuredSecrets.some((secret) => authorization === `Bearer ${secret}`);
}
