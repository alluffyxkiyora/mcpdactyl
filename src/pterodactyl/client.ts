import type { ResolvedPanel } from "../config/panels.js";
import { PteroApiError, type PteroErrorDetail } from "./errors.js";

/** `admin` is the Admin API of Pterodactyl 2.0; it takes a root administrator's client key. */
export type ApiKind = "client" | "application" | "admin";

export interface RequestOptions {
  query?: Record<string, string | number | boolean | string[] | undefined>;
  body?: unknown;
  rawBody?: string;
  /** Sent as multipart/form-data; the boundary header is left to fetch. */
  formData?: FormData;
  contentType?: string;
  responseType?: "json" | "text";
  timeoutMs?: number;
  maxRetries?: number;
}

const ACCEPT = "Application/vnd.pterodactyl.v1+json";

function keyFor(panel: ResolvedPanel, kind: ApiKind): string {
  // 2.0 lets a root administrator's client key stand in for an application key.
  const key =
    kind === "application"
      ? (panel.applicationKey ?? (panel.apiVersion === "2" ? panel.clientKey : undefined))
      : panel.clientKey;
  if (!key) {
    const prefix = kind === "application" ? "ptla_" : "ptlc_";
    const label = kind === "admin" ? "client (root admin)" : kind;
    throw new Error(
      `panel '${panel.name}' has no ${label} API key (${prefix}…). add one with panel_add or pass it inline.`,
    );
  }
  return key;
}

function buildQuery(query?: RequestOptions["query"]): string {
  if (!query) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined) continue;
    sp.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function pteroRequest<T = unknown>(
  panel: ResolvedPanel,
  kind: ApiKind,
  method: string,
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const key = keyFor(panel, kind);
  const url = `${panel.baseUrl}/api/${kind}${path}${buildQuery(opts.query)}`;
  const maxRetries = opts.maxRetries ?? 2;
  const hasForm = opts.formData !== undefined;
  const hasRaw = !hasForm && opts.rawBody !== undefined;
  const hasJson = !hasForm && !hasRaw && opts.body !== undefined;

  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 30_000);
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: ACCEPT,
          ...(hasRaw ? { "Content-Type": opts.contentType ?? "text/plain" } : {}),
          ...(hasJson ? { "Content-Type": "application/json" } : {}),
        },
        body: hasForm
          ? opts.formData
          : hasRaw
            ? opts.rawBody
            : hasJson
              ? JSON.stringify(opts.body)
              : undefined,
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status === 429 && attempt < maxRetries) {
      const retryAfter = Number(res.headers.get("Retry-After")) || 2 ** attempt;
      await delay(Math.min(retryAfter, 30) * 1000);
      continue;
    }

    if (res.status === 204) return undefined as T;

    const text = await res.text();

    if (!res.ok) {
      if (res.status >= 500 && attempt < maxRetries) {
        await delay(2 ** attempt * 1000);
        continue;
      }
      let errors: PteroErrorDetail[] = [];
      try {
        errors = (JSON.parse(text) as { errors?: PteroErrorDetail[] }).errors ?? [];
      } catch {
        // non-JSON error body; keep empty
      }
      throw new PteroApiError(res.status, errors, `HTTP ${res.status} from ${method} ${path}`);
    }

    if (text.length === 0) return undefined as T;
    if (opts.responseType === "text") return text as T;
    return JSON.parse(text) as T;
  }
}
