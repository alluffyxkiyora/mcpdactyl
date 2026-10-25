import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerClientSettingsTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "server_activity",
    {
      title: "Server activity log",
      description: "Get the server's activity log.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
        event: z.string().optional().describe("Filter by event name, e.g. server:power.start."),
        sort: z.string().optional().describe("timestamp; prefix - for descending."),
        include: z.string().optional().describe("e.g. actor"),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "client", "GET", `/servers/${args.server}/activity`, {
            query: {
              page: args.page,
              per_page: args.perPage,
              "filter[event]": args.event,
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
    "server_startup_get",
    {
      title: "Get startup config",
      description: "Get the server's startup command and configurable variables.",
      inputSchema: { ...panelArg, server: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(await pteroRequest(panel, "client", "GET", `/servers/${args.server}/startup`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "server_set_variable",
    {
      title: "Set startup variable",
      description: "Set the value of a startup environment variable.",
      inputSchema: { ...panelArg, server: z.string(), key: z.string(), value: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "PUT",
          `/servers/${args.server}/startup/variable`,
          {
            body: { key: args.key, value: args.value },
          },
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "server_rename",
    {
      title: "Rename server",
      description: "Change the server's name and optionally its description.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        name: z.string(),
        description: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `/servers/${args.server}/settings/rename`, {
          body: { name: args.name, description: args.description },
        });
        return ok({ server: args.server, name: args.name, renamed: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "server_reinstall",
    {
      title: "Reinstall server",
      description: "Trigger a server reinstall. This can wipe server files; use with care.",
      inputSchema: { ...panelArg, server: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `/servers/${args.server}/settings/reinstall`);
        return ok({ server: args.server, reinstalling: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "server_docker_image",
    {
      title: "Set Docker image",
      description: "Change the server's Docker image (must be one allowed by its egg).",
      inputSchema: { ...panelArg, server: z.string(), docker_image: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(
          panel,
          "client",
          "PUT",
          `/servers/${args.server}/settings/docker-image`,
          {
            body: { docker_image: args.docker_image },
          },
        );
        return ok({ server: args.server, docker_image: args.docker_image, updated: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
