import type { ApiVersion, ResolvedPanel } from "../config/panels.js";

const ACCEPT = "Application/vnd.pterodactyl.v1+json";

/**
 * Which major version a panel runs, read from whether a 2.0-only route exists.
 *
 * `/api/admin/*` is new in 2.0, so a missing route (404) means 1.x. Any other status
 * (200, 401, 403) means the route exists, whatever the key was allowed to do. Without a
 * client key the Application API's `/tags` route plays the same part. A network error or
 * a 5xx proves nothing, so the answer is then undefined rather than a guess.
 */
export async function detectApiVersion(
  panel: Pick<ResolvedPanel, "baseUrl" | "clientKey" | "applicationKey">,
  timeoutMs = 8000,
): Promise<ApiVersion | undefined> {
  const probe = panel.clientKey
    ? { path: "/api/admin/version", key: panel.clientKey }
    : panel.applicationKey
      ? { path: "/api/application/tags", key: panel.applicationKey }
      : undefined;
  if (!probe) return undefined;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${panel.baseUrl}${probe.path}`, {
      headers: { Authorization: `Bearer ${probe.key}`, Accept: ACCEPT },
      signal: ctrl.signal,
    });
    if (res.status === 404) return "1";
    if (res.status >= 500 || res.status === 429) return undefined;
    return "2";
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
