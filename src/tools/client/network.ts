import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerClientNetworkTools(server: McpServer, registry: PanelRegistry): void {
  const base = (s: string) => `/servers/${s}/network/allocations`;

  server.registerTool(
    "network_list",
    {
      title: "List allocations",
      description: "List the server's network allocations (IP/port assignments).",
      inputSchema: { ...panelArg, server: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "GET", base(args.server));
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "network_assign",
    {
      title: "Assign an allocation",
      description:
        "Request a new allocation. With no ip/port the next available one is auto-assigned.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        ip: z.string().optional(),
        port: z.number().int().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const body =
          args.ip !== undefined || args.port !== undefined
            ? { ip: args.ip, port: args.port }
            : undefined;
        const res = await pteroRequest(panel, "client", "POST", base(args.server), { body });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "network_set_primary",
    {
      title: "Set primary allocation",
      description: "Mark an allocation as the server's primary.",
      inputSchema: { ...panelArg, server: z.string(), allocation: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.allocation}/primary`,
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "network_set_notes",
    {
      title: "Set allocation notes",
      description: "Update the notes on an allocation.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        allocation: z.number().int(),
        notes: z.string(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.allocation}`,
          { body: { notes: args.notes } },
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "network_delete",
    {
      title: "Delete an allocation",
      description: "Unassign an allocation from the server.",
      inputSchema: { ...panelArg, server: z.string(), allocation: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "DELETE", `${base(args.server)}/${args.allocation}`);
        return ok({ allocation: args.allocation, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
