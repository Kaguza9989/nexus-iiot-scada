/**
 * Resolve public application origin dynamically across local dev, Docker, Vercel, and proxies.
 */
export function resolveRequestOrigin(
  headerStore?: Pick<Headers, "get"> | null,
  fallbackOrigin?: string | null
): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configuredUrl && !configuredUrl.includes("localhost")) {
    return configuredUrl.replace(/\/+$/, "");
  }

  if (headerStore) {
    const forwardedHost = headerStore.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = forwardedHost || headerStore.get("host")?.split(",")[0]?.trim();
    if (host) {
      const forwardedProto = headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim();
      const isLocalHost = host.startsWith("localhost") || host.startsWith("127.0.0.1");
      const proto = forwardedProto || (isLocalHost ? "http" : "https");
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`.replace(/\/+$/, "");
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`.replace(/\/+$/, "");
  }

  if (fallbackOrigin && !fallbackOrigin.includes("0.0.0.0")) {
    return fallbackOrigin.replace(/\/+$/, "");
  }

  return (configuredUrl || "http://localhost:3000").replace(/\/+$/, "");
}
