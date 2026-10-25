import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerAdminLocationTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "admin_location_list",
    {
      title: "List locations",
      description: "List all configured locations (admin).",
      inputSchema: {
        ...panelArg,
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
        short: z.string().optional().describe("Filter by short code."),
        long: z.string().optional().describe("Filter by description."),
        sort: z.string().optional().describe("id, short or long; prefix - for descending."),
        include: z.string().optional().describe("e.g. nodes,servers"),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", "/locations", {
            query: {
              page: args.page,
              per_page: args.perPage,
              "filter[short]": args.short,
              "filter[long]": args.long,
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
    "admin_location_get",
    {
      title: "Get a location",
      description: "Get one location by id.",
      inputSchema: { ...panelArg, location: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(await pteroRequest(panel, "application", "GET", `/locations/${args.location}`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_location_create",
    {
      title: "Create a location",
      description: "Create a location. short is the short code; long is an optional description.",
      inputSchema: { ...panelArg, short: z.string(), long: z.string().optional() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "POST", "/locations", {
            body: { short: args.short, long: args.long },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_location_update",
    {
      title: "Update a location",
      description: "Update a location's short code or description.",
      inputSchema: {
        ...panelArg,
        location: z.number().int(),
        short: z.string().optional(),
        long: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "PATCH", `/locations/${args.location}`, {
            body: { short: args.short, long: args.long },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_location_delete",
    {
      title: "Delete a location",
      description: "Delete a location.",
      inputSchema: { ...panelArg, location: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "application", "DELETE", `/locations/${args.location}`);
        return ok({ location: args.location, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
