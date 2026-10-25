import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";
import { resolveRequiring } from "../guard.js";

export function registerAdminNodeTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "admin_node_list",
    {
      title: "List nodes",
      description: "List all Wings nodes (admin).",
      inputSchema: {
        ...panelArg,
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
        name: z.string().optional(),
        fqdn: z.string().optional(),
        uuid: z.string().optional(),
        daemon_token_id: z.string().optional(),
        sort: z.string().optional().describe("id or uuid; prefix - for descending."),
        include: z.string().optional().describe("e.g. allocations,location,servers"),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", "/nodes", {
            query: {
              page: args.page,
              per_page: args.perPage,
              "filter[name]": args.name,
              "filter[fqdn]": args.fqdn,
              "filter[uuid]": args.uuid,
              "filter[daemon_token_id]": args.daemon_token_id,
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
    "admin_node_get",
    {
      title: "Get a node",
      description: "Get one node. Set include to e.g. allocations,location.",
      inputSchema: { ...panelArg, node: z.number().int(), include: z.string().optional() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", `/nodes/${args.node}`, {
            query: { include: args.include },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_node_deployable",
    {
      title: "List deployable nodes",
      description:
        "List nodes with enough free memory and disk for a new server, optionally limited to locations.",
      inputSchema: {
        ...panelArg,
        memory: z.number().int().positive().describe("Required memory in MB."),
        disk: z.number().int().positive().describe("Required disk in MB."),
        location_ids: z.array(z.number().int()).optional(),
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
      },
    },
    async (args) => {
      try {
        const panel = await resolveRequiring(registry, args, "2", "admin_node_deployable");
        return ok(
          await pteroRequest(panel, "application", "GET", "/nodes/deployable", {
            query: {
              memory: args.memory,
              disk: args.disk,
              location_ids: args.location_ids?.map(String),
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
    "admin_node_config",
    {
      title: "Get node configuration",
      description: "Get the Wings configuration for a node.",
      inputSchema: { ...panelArg, node: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", `/nodes/${args.node}/configuration`),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_node_create",
    {
      title: "Create a node",
      description: "Create a new Wings node.",
      inputSchema: {
        ...panelArg,
        name: z.string(),
        location_id: z.number().int(),
        fqdn: z.string(),
        scheme: z.enum(["https", "http"]),
        memory: z.number().int(),
        disk: z.number().int(),
        daemon_sftp: z.number().int(),
        daemon_listen: z.number().int(),
        upload_size: z.number().int(),
        description: z.string().optional(),
        behind_proxy: z.boolean().optional(),
        public: z.boolean().optional(),
        daemon_base: z.string().optional(),
        memory_overallocate: z.number().int().optional(),
        disk_overallocate: z.number().int().optional(),
        maintenance_mode: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "POST", "/nodes", {
            body: {
              name: args.name,
              location_id: args.location_id,
              fqdn: args.fqdn,
              scheme: args.scheme,
              memory: args.memory,
              memory_overallocate: args.memory_overallocate ?? 0,
              disk: args.disk,
              disk_overallocate: args.disk_overallocate ?? 0,
              daemon_sftp: args.daemon_sftp,
              daemon_listen: args.daemon_listen,
              upload_size: args.upload_size,
              description: args.description,
              behind_proxy: args.behind_proxy ?? false,
              public: args.public ?? true,
              daemon_base: args.daemon_base ?? "/var/lib/pterodactyl/volumes",
              maintenance_mode: args.maintenance_mode ?? false,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_node_update",
    {
      title: "Update a node",
      description:
        "Update a node. Only provided fields are sent; the panel may require a full config on some versions.",
      inputSchema: {
        ...panelArg,
        node: z.number().int(),
        name: z.string().optional(),
        description: z.string().optional(),
        location_id: z.number().int().optional(),
        fqdn: z.string().optional(),
        scheme: z.enum(["https", "http"]).optional(),
        memory: z.number().int().optional(),
        memory_overallocate: z.number().int().optional(),
        disk: z.number().int().optional(),
        disk_overallocate: z.number().int().optional(),
        upload_size: z.number().int().optional(),
        daemon_sftp: z.number().int().optional(),
        daemon_listen: z.number().int().optional(),
        daemon_base: z.string().optional(),
        maintenance_mode: z.boolean().optional(),
        behind_proxy: z.boolean().optional(),
        public: z.boolean().optional(),
        reset_secret: z
          .boolean()
          .optional()
          .describe("Roll the daemon token; the node must then be reconfigured."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "PATCH", `/nodes/${args.node}`, {
            body: {
              name: args.name,
              description: args.description,
              location_id: args.location_id,
              fqdn: args.fqdn,
              scheme: args.scheme,
              memory: args.memory,
              memory_overallocate: args.memory_overallocate,
              disk: args.disk,
              disk_overallocate: args.disk_overallocate,
              upload_size: args.upload_size,
              daemon_sftp: args.daemon_sftp,
              daemon_listen: args.daemon_listen,
              daemon_base: args.daemon_base,
              maintenance_mode: args.maintenance_mode,
              behind_proxy: args.behind_proxy,
              public: args.public,
              reset_secret: args.reset_secret,
            },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_node_delete",
    {
      title: "Delete a node",
      description: "Delete a node (must have no servers).",
      inputSchema: { ...panelArg, node: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "application", "DELETE", `/nodes/${args.node}`);
        return ok({ node: args.node, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_node_alloc_list",
    {
      title: "List node allocations",
      description: "List the allocations (IP/port pairs) on a node.",
      inputSchema: {
        ...panelArg,
        node: z.number().int(),
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
        ip: z.string().optional(),
        port: z.string().optional(),
        ip_alias: z.string().optional(),
        server_id: z.string().optional().describe("Allocations assigned to this server id."),
        include: z.string().optional().describe("e.g. node,server"),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "application", "GET", `/nodes/${args.node}/allocations`, {
            query: {
              page: args.page,
              per_page: args.perPage,
              "filter[ip]": args.ip,
              "filter[port]": args.port,
              "filter[ip_alias]": args.ip_alias,
              "filter[server_id]": args.server_id,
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
    "admin_node_alloc_create",
    {
      title: "Create node allocations",
      description:
        "Add allocations to a node. ports accepts single ports and ranges like 25565-25570.",
      inputSchema: {
        ...panelArg,
        node: z.number().int(),
        ip: z.string(),
        ip_alias: z.string().optional(),
        ports: z.array(z.string()).min(1),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "application", "POST", `/nodes/${args.node}/allocations`, {
          body: { ip: args.ip, alias: args.ip_alias, ports: args.ports },
        });
        return ok({ node: args.node, added: args.ports });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "admin_node_alloc_delete",
    {
      title: "Delete a node allocation",
      description: "Delete a single allocation from a node.",
      inputSchema: { ...panelArg, node: z.number().int(), allocation: z.number().int() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(
          panel,
          "application",
          "DELETE",
          `/nodes/${args.node}/allocations/${args.allocation}`,
        );
        return ok({ node: args.node, allocation: args.allocation, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
