import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, ok, panelArg } from "../common.js";
import { resolveRequiring } from "../guard.js";

export function registerAdminTagTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "admin_tag_list",
    {
      title: "List egg tags",
      description:
        "List the tags that group eggs. Pterodactyl 2.0 only; they replace nests. A tag converted from a nest carries legacy_nest_id.",
      inputSchema: {
        ...panelArg,
        name: z.string().optional(),
        slug: z.string().optional(),
        sort: z.string().optional().describe("id, name or slug; prefix - for descending."),
        include: z.string().optional().describe("eggs and/or nodes."),
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
      },
    },
    async (args) => {
      try {
        const panel = await resolveRequiring(registry, args, "2", "admin_tag_list");
        return ok(
          await pteroRequest(panel, "application", "GET", "/tags", {
            query: {
              "filter[name]": args.name,
              "filter[slug]": args.slug,
              sort: args.sort,
              include: args.include,
              page: args.page,
              per_page: args.perPage,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_tag_get",
    {
      title: "Get an egg tag",
      description: "Get one egg tag by id. Pterodactyl 2.0 only.",
      inputSchema: {
        ...panelArg,
        tag: z.number().int(),
        include: z.string().optional().describe("eggs and/or nodes."),
      },
    },
    async (args) => {
      try {
        const panel = await resolveRequiring(registry, args, "2", "admin_tag_get");
        return ok(
          await pteroRequest(panel, "application", "GET", `/tags/${args.tag}`, {
            query: { include: args.include },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );
}
