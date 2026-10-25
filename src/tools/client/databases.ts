import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerClientDatabaseTools(server: McpServer, registry: PanelRegistry): void {
  const base = (s: string) => `/servers/${s}/databases`;

  server.registerTool(
    "db_list",
    {
      title: "List databases",
      description: "List the server's databases.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        includePassword: z
          .boolean()
          .optional()
          .describe("Include the database password in the response."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "GET", base(args.server), {
          query: { include: args.includePassword ? "password" : undefined },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "db_create",
    {
      title: "Create a database",
      description: "Create a new database on the server.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        database: z.string().describe("Database name."),
        remote: z.string().optional().describe("Allowed connection host, e.g. % (default)."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "POST", base(args.server), {
          body: { database: args.database, remote: args.remote ?? "%" },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "db_rotate_password",
    {
      title: "Rotate database password",
      description: "Generate a new password for a database.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        database: z.string().describe("Database id."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.database}/rotate-password`,
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "db_delete",
    {
      title: "Delete a database",
      description: "Delete a database from the server.",
      inputSchema: { ...panelArg, server: z.string(), database: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "DELETE", `${base(args.server)}/${args.database}`);
        return ok({ database: args.database, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
