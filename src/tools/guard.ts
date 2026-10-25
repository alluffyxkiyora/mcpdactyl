import type { ApiVersion, PanelRegistry, ResolvedPanel } from "../config/panels.js";
import { inlineFrom } from "./common.js";

interface PanelArgs {
  panel?: string;
  baseUrl?: string;
  clientKey?: string;
  applicationKey?: string;
}

const label = (v: ApiVersion): string => (v === "2" ? "Pterodactyl 2.0" : "Pterodactyl 1.x");

/** The panel a call targets, with its API version probed if it is not known yet. */
export async function resolveVersioned(
  registry: PanelRegistry,
  args: PanelArgs,
): Promise<ResolvedPanel> {
  const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
  return registry.ensureVersion(panel);
}

/**
 * Like resolveVersioned, but fails with a plain message when the panel runs the other
 * major version. A version that cannot be determined is let through so the panel itself
 * answers. A cached answer that disagrees is probed again once, since the panel may have
 * been upgraded since it was cached.
 */
export async function resolveRequiring(
  registry: PanelRegistry,
  args: PanelArgs,
  need: ApiVersion,
  what: string,
): Promise<ResolvedPanel> {
  let panel = await resolveVersioned(registry, args);
  if (panel.apiVersion !== undefined && panel.apiVersion !== need) {
    panel = await registry.ensureVersion(panel, { refresh: true });
  }
  if (panel.apiVersion !== undefined && panel.apiVersion !== need) {
    const other = need === "2" ? "admin_nest_list and the nest routes" : "the tag routes";
    throw new Error(
      `${what} needs ${label(need)}; panel '${panel.name}' runs ${label(panel.apiVersion)}. ` +
        `Use ${other} there, or pin the version with panel_add apiVersion.`,
    );
  }
  return panel;
}
