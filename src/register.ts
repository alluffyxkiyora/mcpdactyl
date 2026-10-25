import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { PanelRegistry } from "./config/panels.js";
import { registerAdminApiTools } from "./tools/admin/register.js";
import { registerAdminDatabaseTools } from "./tools/application/databases.js";
import { registerAdminLocationTools } from "./tools/application/locations.js";
import { registerAdminNestTools } from "./tools/application/nests.js";
import { registerAdminNodeTools } from "./tools/application/nodes.js";
import { registerAdminServerTools } from "./tools/application/servers.js";
import { registerAdminTagTools } from "./tools/application/tags.js";
import { registerAdminUserTools } from "./tools/application/users.js";
import { registerClientAccountTools } from "./tools/client/account.js";
import { registerClientBackupTools } from "./tools/client/backups.js";
import { registerClientDatabaseTools } from "./tools/client/databases.js";
import { registerClientFileTools } from "./tools/client/files.js";
import { registerClientNetworkTools } from "./tools/client/network.js";
import { registerClientScheduleTools } from "./tools/client/schedules.js";
import { registerClientServerTools } from "./tools/client/servers.js";
import { registerClientSettingsTools } from "./tools/client/settings.js";
import { registerClientSubuserTools } from "./tools/client/subusers.js";
import { VersionGate } from "./tools/gate.js";
import { registerPanelTools } from "./tools/panels.js";

export type ToolsMode = "client" | "admin" | "all";

export function normalizeToolsMode(raw: string | undefined): ToolsMode {
  const v = (raw ?? "client").toLowerCase();
  return v === "admin" || v === "all" ? v : "client";
}

/**
 * Register every tool group except the WebSocket console (Node-only via the `ws` package).
 * Shared by the Node entry and the Cloudflare Worker entry so they expose the same surface.
 */
export function registerCore(
  rawServer: McpServer,
  registry: PanelRegistry,
  mode: ToolsMode,
): VersionGate {
  const gate = new VersionGate();
  const server = gate.track(rawServer);
  const wantClient = mode === "client" || mode === "all";
  const wantAdmin = mode === "admin" || mode === "all";

  registerPanelTools(server, registry, gate);

  if (wantClient) {
    registerClientServerTools(server, registry);
    registerClientSettingsTools(server, registry);
    registerClientFileTools(server, registry);
    registerClientDatabaseTools(server, registry);
    registerClientScheduleTools(server, registry);
    registerClientNetworkTools(server, registry);
    registerClientBackupTools(server, registry);
    registerClientSubuserTools(server, registry);
    registerClientAccountTools(server, registry);
  }

  if (wantAdmin) {
    registerAdminUserTools(server, registry);
    registerAdminServerTools(server, registry);
    registerAdminDatabaseTools(server, registry);
    registerAdminNodeTools(server, registry);
    registerAdminLocationTools(server, registry);
    registerAdminNestTools(server, registry);
    registerAdminTagTools(server, registry);
    registerAdminApiTools(server, registry);
  }

  gate.apply(registry.cachedVersion());
  return gate;
}
