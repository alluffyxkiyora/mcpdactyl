import type { PanelProfile, PanelStore } from "../src/config/panels.js";

const KEY = "panels";

/** A corrupt payload must not take down every session: fall back to an empty list. */
function parsePanels(raw: string): PanelProfile[] {
  try {
    const parsed = JSON.parse(raw) as PanelProfile[] | { panels?: PanelProfile[] };
    if (Array.isArray(parsed)) return parsed;
    return parsed?.panels ?? [];
  } catch {
    return [];
  }
}

/**
 * Cloudflare Workers KV-backed panel store, shared across all MCP sessions.
 * If MCPDACTYL_PANELS is set (a JSON seed) the store is read-only and ignores KV.
 */
export class KvPanelStore implements PanelStore {
  constructor(
    private readonly kv: KVNamespace,
    private readonly seed?: string,
  ) {}

  async load(): Promise<PanelProfile[]> {
    if (this.seed && this.seed.length > 0) return parsePanels(this.seed);
    const raw = await this.kv.get(KEY);
    return raw ? parsePanels(raw) : [];
  }

  async save(panels: PanelProfile[]): Promise<void> {
    if (this.seed && this.seed.length > 0) return; // seeded => read-only
    await this.kv.put(KEY, JSON.stringify(panels));
  }
}
