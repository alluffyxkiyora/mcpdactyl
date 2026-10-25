import type { McpServer, RegisteredTool } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ApiVersion, PanelRegistry } from "../config/panels.js";

/** Tools that only exist on a 1.x panel. */
const V1_ONLY = new Set(["admin_nest_list", "admin_nest_get"]);
/** Small 2.0 additions to the Application API. */
const V2_ONLY = new Set(["admin_tag_list", "admin_tag_get", "admin_node_deployable"]);
/** The Admin API: over a hundred tools, so only shown once a 2.0 panel is known. */
const ADMIN_API = "adminapi_";

/**
 * Which tools are offered for which panel version.
 *
 * While the version is unknown the small 1.x and 2.0 sets are both offered and the Admin
 * API is not. Hiding is a courtesy to the model's context; every version-bound tool also
 * checks the version itself when called, because a session can name another panel on each
 * call.
 */
export class VersionGate {
  private readonly tools = new Map<string, RegisteredTool>();

  /** A view of `server` whose registerTool also records each tool for later hiding. */
  track(server: McpServer): McpServer {
    const tools = this.tools;
    return new Proxy(server, {
      get(target, prop) {
        if (prop === "registerTool") {
          return (name: string, ...rest: unknown[]) => {
            const register = target.registerTool as (...a: unknown[]) => RegisteredTool;
            const tool = register.call(target, name, ...rest);
            tools.set(name, tool);
            return tool;
          };
        }
        const value = Reflect.get(target, prop, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }

  /** Probes the panel a call would use now (if any) and shows the tools for its version. */
  async refresh(
    registry: PanelRegistry,
    opts: { panel?: string; force?: boolean } = {},
  ): Promise<ApiVersion | undefined> {
    try {
      const panel = await registry.resolve({ panel: opts.panel });
      const { apiVersion } = await registry.ensureVersion(panel, { refresh: opts.force });
      this.apply(apiVersion);
      return apiVersion;
    } catch {
      return undefined;
    }
  }

  apply(version: ApiVersion | undefined): void {
    for (const [name, tool] of this.tools) {
      const on = name.startsWith(ADMIN_API)
        ? version === "2"
        : V1_ONLY.has(name)
          ? version !== "2"
          : V2_ONLY.has(name)
            ? version !== "1"
            : true;
      if (tool.enabled !== on) {
        if (on) tool.enable();
        else tool.disable();
      }
    }
  }
}
