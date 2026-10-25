import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

const environment = z.record(z.union([z.string(), z.number(), z.boolean()]));
const limits = z.object({
  memory: z.number().int(),
  swap: z.number().int(),
  disk: z.number().int(),
  io: z.number().int(),
  cpu: z.number().int(),
  threads: z.string().nullable().optional().describe('CPU pinning, e.g. "0-3"; null for none.'),
});
const eggRef = z
  .union([z.number().int(), z.string()])
  .describe("Egg id (number). On 2.0 an egg uuid string is also accepted.");
const featureLimits = z.object({
  databases: z.number().int(),
  allocations: z.number().int(),
  backups: z.number().int(),
});

export function registerAdminServerTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "admin_server_list",
    {
      title: "List all servers (admin)",
      description: "List every server on the panel.",
      inputSchema: {
        ...panelArg,
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
        include: z.string().optional().describe("e.g. allocations,user,node,egg"),
        name: z.string().optional(),
        uuid: z.string().optional(),
        uuid_short: z.string().optional(),
        description: z.string().optional(),
        image: z.string().optional().describe("Docker image."),
        external_id: z.string().optional(),
        search: z.string().optional().describe("Free-text match across several fields."),
        sort: z.string().optional().describe("id or uuid; prefix - for descending."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", "/servers", {
            query: {
              page: args.page,
              per_page: args.perPage,
              include: args.include,
              "filter[name]": args.name,
              "filter[uuid]": args.uuid,
              "filter[uuidShort]": args.uuid_short,
              "filter[description]": args.description,
              "filter[image]": args.image,
              "filter[external_id]": args.external_id,
              search: args.search,
              sort: args.sort,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_get",
    {
      title: "Get a server (admin)",
      description: "Get a server by its internal id.",
      inputSchema: { ...panelArg, server: z.number().int(), include: z.string().optional() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", `/servers/${args.server}`, {
            query: { include: args.include },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_get_external",
    {
      title: "Get a server by external id (admin)",
      description: "Look up a server by its external id.",
      inputSchema: { ...panelArg, externalId: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", `/servers/external/${args.externalId}`),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_create",
    {
      title: "Create a server (admin)",
      description:
        "Deploy a new server. user/egg are ids. Give allocation_default (an allocation id on the target node) or deploy (the panel picks a node and allocation).",
      inputSchema: {
        ...panelArg,
        name: z.string(),
        user: z.number().int(),
        egg: eggRef,
        docker_image: z.string(),
        startup: z.string(),
        environment,
        limits,
        feature_limits: featureLimits,
        oom_disabled: z.boolean().optional(),
        allocation_default: z.number().int().optional(),
        allocation_additional: z.array(z.number().int()).optional(),
        deploy: z
          .object({
            locations: z.array(z.number().int()).min(1),
            dedicated_ip: z.boolean().optional(),
            port_range: z.array(z.string()).optional(),
            tags: z.array(z.string()).optional().describe("2.0 only. Node deployment tag slugs."),
          })
          .optional()
          .describe("Automatic deployment constraints, used instead of allocation_default."),
        description: z.string().optional(),
        start_on_completion: z.boolean().optional(),
        skip_scripts: z.boolean().optional(),
        external_id: z.string().optional(),
      },
    },
    async (args) => {
      try {
        if (args.allocation_default === undefined && args.deploy === undefined) {
          throw new Error("give allocation_default or deploy");
        }
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "POST", "/servers", {
            body: {
              name: args.name,
              user: args.user,
              egg: args.egg,
              docker_image: args.docker_image,
              startup: args.startup,
              environment: args.environment,
              limits: args.limits,
              feature_limits: args.feature_limits,
              oom_disabled: args.oom_disabled,
              allocation:
                args.allocation_default === undefined
                  ? undefined
                  : { default: args.allocation_default, additional: args.allocation_additional },
              deploy: args.deploy,
              description: args.description,
              start_on_completion: args.start_on_completion,
              skip_scripts: args.skip_scripts,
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
    "admin_server_update_details",
    {
      title: "Update server details (admin)",
      description: "Update a server's name, owner, external id, or description.",
      inputSchema: {
        ...panelArg,
        server: z.number().int(),
        name: z.string(),
        user: z.number().int().describe("Owner user id (required by the panel)."),
        external_id: z.string().optional(),
        description: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "PATCH", `/servers/${args.server}/details`, {
            body: {
              name: args.name,
              user: args.user,
              external_id: args.external_id,
              description: args.description,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_update_build",
    {
      title: "Update server build (admin)",
      description:
        "Change a server's resource limits, primary allocation, and which allocations are " +
        "attached to it. add_allocations is the only way the application API can attach an " +
        "allocation to a server: the client endpoint needs the panel's auto-allocation feature, " +
        "which is off by default.",
      inputSchema: {
        ...panelArg,
        server: z.number().int(),
        allocation: z.number().int().describe("Primary allocation id. Must already be attached."),
        memory: z.number().int(),
        swap: z.number().int(),
        disk: z.number().int(),
        io: z.number().int(),
        cpu: z.number().int(),
        threads: z
          .string()
          .nullable()
          .optional()
          .describe('CPU pinning, e.g. "0-3"; null for none.'),
        feature_limits: featureLimits,
        oom_disabled: z.boolean().optional(),
        add_allocations: z
          .array(z.number().int())
          .optional()
          .describe("Allocation ids on the server's node to attach. They must be unassigned."),
        remove_allocations: z
          .array(z.number().int())
          .optional()
          .describe("Allocation ids to detach. The primary allocation cannot be removed."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "PATCH", `/servers/${args.server}/build`, {
            body: {
              allocation: args.allocation,
              memory: args.memory,
              swap: args.swap,
              disk: args.disk,
              io: args.io,
              cpu: args.cpu,
              threads: args.threads,
              feature_limits: args.feature_limits,
              oom_disabled: args.oom_disabled,
              add_allocations: args.add_allocations,
              remove_allocations: args.remove_allocations,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_server_update_startup",
    {
      title: "Update server startup (admin)",
      description: "Change a server's startup command, egg, image, and environment variables.",
      inputSchema: {
        ...panelArg,
        server: z.number().int(),
        startup: z.string(),
        environment,
        egg: eggRef,
        image: z.string(),
        skip_scripts: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "PATCH", `/servers/${args.server}/startup`, {
            body: {
              startup: args.startup,
              environment: args.environment,
              egg: args.egg,
              image: args.image,
              skip_scripts: args.skip_scripts ?? false,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  for (const action of ["suspend", "unsuspend", "reinstall"] as const) {
    server.registerTool(
      `admin_server_${action}`,
      {
        title: `${action[0]?.toUpperCase()}${action.slice(1)} a server (admin)`,
        description: `${action} a server by its internal id.`,
        inputSchema: { ...panelArg, server: z.number().int() },
      },
      async (args) => {
        try {
          const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
          await pteroRequest(panel, "application", "POST", `/servers/${args.server}/${action}`);
          return ok({ server: args.server, action });
        } catch (e) {
          return fail(e);
        }
      },
    );
  }

  server.registerTool(
    "admin_server_delete",
    {
      title: "Delete a server (admin)",
      description: "Delete a server. Set force to delete even if the node is unreachable.",
      inputSchema: { ...panelArg, server: z.number().int(), force: z.boolean().optional() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const path = args.force ? `/servers/${args.server}/force` : `/servers/${args.server}`;
        await pteroRequest(panel, "application", "DELETE", path);
        return ok({ server: args.server, deleted: true, forced: args.force ?? false });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
