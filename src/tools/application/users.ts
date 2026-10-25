import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerAdminUserTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "admin_user_list",
    {
      title: "List panel users",
      description: "List all users on the panel (admin).",
      inputSchema: {
        ...panelArg,
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
        filterEmail: z.string().optional().describe("Same as email."),
        email: z.string().optional().describe("Filter by email."),
        username: z.string().optional(),
        uuid: z.string().optional(),
        external_id: z.string().optional(),
        sort: z.string().optional().describe("id, uuid or username; prefix - for descending."),
        include: z.string().optional().describe("e.g. servers"),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", "/users", {
            query: {
              page: args.page,
              per_page: args.perPage,
              "filter[email]": args.email ?? args.filterEmail,
              "filter[username]": args.username,
              "filter[uuid]": args.uuid,
              "filter[external_id]": args.external_id,
              sort: args.sort,
              include: args.include,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_user_get",
    {
      title: "Get a user",
      description: "Get a panel user by id. Set includeServers to include their servers.",
      inputSchema: { ...panelArg, user: z.number().int(), includeServers: z.boolean().optional() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", `/users/${args.user}`, {
            query: { include: args.includeServers ? "servers" : undefined },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_user_get_external",
    {
      title: "Get a user by external id",
      description: "Look up a panel user by external id.",
      inputSchema: { ...panelArg, externalId: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", `/users/external/${args.externalId}`),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_user_create",
    {
      title: "Create a user",
      description: "Create a new panel user.",
      inputSchema: {
        ...panelArg,
        email: z.string().email(),
        username: z.string(),
        first_name: z.string(),
        last_name: z.string(),
        password: z.string().optional().describe("Omit to let the panel email a setup link."),
        language: z.string().optional(),
        root_admin: z.boolean().optional(),
        external_id: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "POST", "/users", {
            body: {
              email: args.email,
              username: args.username,
              first_name: args.first_name,
              last_name: args.last_name,
              password: args.password,
              language: args.language ?? "en",
              root_admin: args.root_admin ?? false,
              external_id: args.external_id,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_user_update",
    {
      title: "Update a user",
      description: "Update a panel user. Only provided fields are sent.",
      inputSchema: {
        ...panelArg,
        user: z.number().int(),
        email: z.string().email().optional(),
        username: z.string().optional(),
        first_name: z.string().optional(),
        last_name: z.string().optional(),
        password: z.string().optional(),
        language: z.string().optional(),
        root_admin: z.boolean().optional(),
        external_id: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "PATCH", `/users/${args.user}`, {
            body: {
              email: args.email,
              username: args.username,
              first_name: args.first_name,
              last_name: args.last_name,
              password: args.password,
              language: args.language,
              root_admin: args.root_admin,
              external_id: args.external_id,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_user_delete",
    {
      title: "Delete a user",
      description: "Delete a panel user.",
      inputSchema: { ...panelArg, user: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "application", "DELETE", `/users/${args.user}`);
        return ok({ user: args.user, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
