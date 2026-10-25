import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { PanelProfile, PanelStore } from "./panels.js";

export interface ConfigShape {
  panels: PanelProfile[];
}

function configDir(): string {
  const override = process.env.MCPDACTYL_CONFIG_DIR;
  if (override && override.length > 0) return override;
  const xdg = process.env.XDG_CONFIG_HOME;
  const base = xdg && xdg.length > 0 ? xdg : join(homedir(), ".config");
  return join(base, "mcpdactyl");
}

export function configPath(): string {
  return join(configDir(), "panels.json");
}

/** Env seed (MCPDACTYL_PANELS) wins and is never written back. */
export async function loadConfig(): Promise<ConfigShape> {
  const seed = process.env.MCPDACTYL_PANELS;
  if (seed && seed.length > 0) {
    const parsed = JSON.parse(seed) as ConfigShape | PanelProfile[];
    const panels = Array.isArray(parsed) ? parsed : (parsed.panels ?? []);
    return { panels };
  }
  const path = configPath();
  if (!existsSync(path)) return { panels: [] };
  const parsed = JSON.parse(await readFile(path, "utf8")) as ConfigShape;
  return { panels: parsed.panels ?? [] };
}

export async function saveConfig(config: ConfigShape): Promise<void> {
  if (process.env.MCPDACTYL_PANELS) return; // env-seeded: ephemeral, do not persist
  if (process.env.MCPDACTYL_STATELESS === "1") return;
  const path = configPath();
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  await chmod(path, 0o600);
}

/** File-backed panel store for the Node (stdio/HTTP) runtime. */
export class FilePanelStore implements PanelStore {
  async load(): Promise<PanelProfile[]> {
    return (await loadConfig()).panels;
  }

  async save(panels: PanelProfile[]): Promise<void> {
    await saveConfig({ panels });
  }
}
