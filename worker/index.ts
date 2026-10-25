import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpAgent } from "agents/mcp";
import { PanelRegistry } from "../src/config/panels.js";
import { normalizeToolsMode, registerCore } from "../src/register.js";
import { KvPanelStore } from "./kv-store.js";

interface Env {
  MCP_OBJECT: DurableObjectNamespace;
  PANELS: KVNamespace;
  MCPDACTYL_TOOLS?: string;
  MCPDACTYL_PANELS?: string;
  MCPDACTYL_HTTP_TOKEN?: string;
}

/**
 * Remote MCP server on Cloudflare Workers. Each MCP session is its own Durable Object
 * (per-session active panel); saved panels are shared via Workers KV.
 * The WebSocket console tool is omitted (the Node `ws` package is not available on Workers).
 */
export class MCPDactylAgent extends McpAgent<Env> {
  server = new McpServer({ name: "mcpdactyl", version: "0.1.0" });

  async init(): Promise<void> {
    const registry = new PanelRegistry(
      new KvPanelStore(this.env.PANELS, this.env.MCPDACTYL_PANELS),
    );
    await registry.ensureLoaded();
    const gate = registerCore(this.server, registry, normalizeToolsMode(this.env.MCPDACTYL_TOOLS));
    await gate.refresh(registry);
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

const mcpHandler = MCPDactylAgent.serve("/mcp");

/** Optional static bearer gate. If MCPDACTYL_HTTP_TOKEN is set, every request must carry it. */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const token = env.MCPDACTYL_HTTP_TOKEN;
    if (token) {
      const provided = request.headers.get("Authorization") ?? "";
      if (!constantTimeEqual(provided, `Bearer ${token}`)) {
        return Response.json(
          { jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized" }, id: null },
          { status: 401 },
        );
      }
    }
    return mcpHandler.fetch(request, env, ctx);
  },
};
