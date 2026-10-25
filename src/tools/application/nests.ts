import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry, ResolvedPanel } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, ok, panelArg } from "../common.js";
import { resolveRequiring, resolveVersioned } from "../guard.js";

interface Resource {
  attributes: Record<string, unknown> & { id?: number; nest?: number; slug?: string };
}
interface Listing {
  object?: string;
  data: Resource[];
}

/** 1.x has no flat egg list; the nests list carries every egg when asked to include them. */
async function allEggs1x(panel: ResolvedPanel): Promise<Resource[]> {
  const nests = await pteroRequest<{
    data: Array<{ attributes: { relationships?: { eggs?: Listing } } }>;
  }>(panel, "application", "GET", "/nests", { query: { include: "eggs", per_page: 100 } });
  return nests.data.flatMap((n) => n.attributes.relationships?.eggs?.data ?? []);
}

/** A nest the 2.0 upgrade turned into a tag keeps its id in legacy_nest_id. */
async function tagSlugOfNest(panel: ResolvedPanel, nest: number): Promise<string> {
  const tags = await pteroRequest<Listing>(panel, "application", "GET", "/tags", {
    query: { per_page: 100 },
  });
  const slug = tags.data.find((t) => t.attributes.legacy_nest_id === nest)?.attributes.slug;
  if (!slug)
    throw new Error(`no tag carries legacy_nest_id ${nest}; list tags with admin_tag_list`);
  return slug;
}

export function registerAdminNestTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "admin_nest_list",
    {
      title: "List nests",
      description:
        "List all nests (server type categories). Pterodactyl 1.x only; 2.0 replaced nests with tags, see admin_tag_list.",
      inputSchema: { ...panelArg },
    },
    async (args) => {
      try {
        const panel = await resolveRequiring(registry, args, "1", "admin_nest_list");
        return ok(await pteroRequest(panel, "application", "GET", "/nests"));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_nest_get",
    {
      title: "Get a nest",
      description: "Get one nest by id. Pterodactyl 1.x only; on 2.0 use admin_tag_get.",
      inputSchema: { ...panelArg, nest: z.number().int(), include: z.string().optional() },
    },
    async (args) => {
      try {
        const panel = await resolveRequiring(registry, args, "1", "admin_nest_get");
        return ok(
          await pteroRequest(panel, "application", "GET", `/nests/${args.nest}`, {
            query: { include: args.include },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_egg_list",
    {
      title: "List eggs",
      description:
        "List eggs (server configurations) on either panel version. Give nest to limit to one nest (on 2.0 the nest id is looked up through the tag's legacy_nest_id) or tag (a tag slug, 2.0 only). Without either, every egg is listed.",
      inputSchema: {
        ...panelArg,
        nest: z
          .number()
          .int()
          .optional()
          .describe("Nest id. Natural on 1.x; mapped to a tag on 2.0."),
        tag: z
          .string()
          .optional()
          .describe("2.0 only. Tag slug; separate several with commas to match any."),
        name: z.string().optional().describe("2.0 only. Filter by egg name."),
        sort: z.string().optional().describe("2.0 only. id or name; prefix - for descending."),
        include: z.string().optional().describe("e.g. variables,config,script (2.0 adds tags)."),
        perPage: z.number().int().positive().max(100).optional().describe("2.0 only."),
      },
    },
    async (args) => {
      try {
        const panel = await resolveVersioned(registry, args);
        const viaNest = args.nest !== undefined && panel.apiVersion !== "2";
        if (panel.apiVersion === "1" && args.tag !== undefined) {
          throw new Error("tag filters need Pterodactyl 2.0; use nest on this panel");
        }
        if (viaNest) {
          return ok(
            await pteroRequest(panel, "application", "GET", `/nests/${args.nest}/eggs`, {
              query: { include: args.include },
            }),
          );
        }
        if (panel.apiVersion === "1") {
          return ok({ object: "list", data: await allEggs1x(panel) });
        }
        const tag = args.nest !== undefined ? await tagSlugOfNest(panel, args.nest) : args.tag;
        return ok(
          await pteroRequest(panel, "application", "GET", "/eggs", {
            query: {
              "filter[tag]": tag,
              "filter[name]": args.name,
              sort: args.sort,
              include: args.include,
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
    "admin_egg_get",
    {
      title: "Get an egg",
      description:
        "Get one egg's configuration on either panel version. nest is optional: 1.x panels need it for the route, and it is looked up from the egg when omitted.",
      inputSchema: {
        ...panelArg,
        egg: z.number().int(),
        nest: z.number().int().optional().describe("1.x only. Looked up when omitted."),
        include: z.string().optional().describe("e.g. variables,config,script (2.0 adds tags)."),
      },
    },
    async (args) => {
      try {
        const panel = await resolveVersioned(registry, args);
        let path = `/eggs/${args.egg}`;
        if (
          panel.apiVersion === "1" ||
          (panel.apiVersion === undefined && args.nest !== undefined)
        ) {
          const nest =
            args.nest ??
            (await allEggs1x(panel)).find((e) => e.attributes.id === args.egg)?.attributes.nest;
          if (nest === undefined) throw new Error(`egg ${args.egg} not found`);
          path = `/nests/${nest}/eggs/${args.egg}`;
        }
        return ok(
          await pteroRequest(panel, "application", "GET", path, {
            query: { include: args.include },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );
}
