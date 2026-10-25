import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerAdminDatabaseTools(server: McpServer, registry: PanelRegistry): void {
  const base = (s: number) => `/servers/${s}/databases`;

  server.registerTool(
    "admin_server_db_list",
    {
      title: "List server databases (admin)",
      description: "List databases for a server by its internal id.",
      inputSchema: { ...panelArg, server: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(await pteroRequest(panel, "application", "GET", base(args.server)));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_db_get",
    {
      title: "Get a server database (admin)",
      description: "Get one database for a server.",
      inputSchema: { ...panelArg, server: z.number().int(), database: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", `${base(args.server)}/${args.database}`),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_db_create",
    {
      title: "Create a server database (admin)",
      description: "Create a database for a server on a given database host.",
      inputSchema: {
        ...panelArg,
        server: z.number().int(),
        database: z.string(),
        remote: z.string().optional(),
        host: z.number().int().describe("Database host id."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "POST", base(args.server), {
            body: { database: args.database, remote: args.remote ?? "%", host: args.host },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_db_reset_password",
    {
      title: "Reset server database password (admin)",
      description: "Generate a new password for a server database.",
      inputSchema: { ...panelArg, server: z.number().int(), database: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(
          panel,
          "application",
          "POST",
          `${base(args.server)}/${args.database}/reset-password`,
        );
        return ok({ server: args.server, database: args.database, passwordReset: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_db_delete",
    {
      title: "Delete a server database (admin)",
      description: "Delete a database from a server.",
      inputSchema: { ...panelArg, server: z.number().int(), database: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "application", "DELETE", `${base(args.server)}/${args.database}`);
        return ok({ server: args.server, database: args.database, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
