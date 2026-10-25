import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerClientServerTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "server_list",
    {
      title: "List servers",
      description: "List servers the client API key can access on the selected panel.",
      inputSchema: {
        ...panelArg,
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
        filter: z.string().optional().describe("Filter by server name."),
        uuid: z.string().optional(),
        description: z.string().optional(),
        external_id: z.string().optional(),
        type: z
          .enum(["owner", "admin", "admin-all"])
          .optional()
          .describe(
            "Scope: owner (default, servers you own), admin (servers you can administer but do not own), admin-all (both). The admin scopes need a key with admin rights.",
          ),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "GET", "", {
          query: {
            page: args.page,
            per_page: args.perPage,
            "filter[name]": args.filter,
            "filter[uuid]": args.uuid,
            "filter[description]": args.description,
            "filter[external_id]": args.external_id,
            type: args.type,
          },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "server_get",
    {
      title: "Get server details",
      description: "Get details for one server by its short identifier or UUID.",
      inputSchema: { ...panelArg, server: z.string().describe("Server short id or UUID.") },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "GET", `/servers/${args.server}`);
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "server_resources",
    {
      title: "Get server resource usage",
      description: "Current state and CPU / memory / disk / network usage for a server.",
      inputSchema: { ...panelArg, server: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "GET", `/servers/${args.server}/resources`);
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "server_power",
    {
      title: "Send power action",
      description: "Send a power signal to a server: start, stop, restart, or kill.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        signal: z.enum(["start", "stop", "restart", "kill"]),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `/servers/${args.server}/power`, {
          body: { signal: args.signal },
        });
        return ok({ server: args.server, signal: args.signal, sent: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "server_command",
    {
      title: "Send console command",
      description: "Send a command to a running server's console. The server must be online.",
      inputSchema: { ...panelArg, server: z.string(), command: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `/servers/${args.server}/command`, {
          body: { command: args.command },
        });
        return ok({ server: args.server, command: args.command, sent: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
