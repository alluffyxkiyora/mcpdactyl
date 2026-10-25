import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerClientBackupTools(server: McpServer, registry: PanelRegistry): void {
  const base = (s: string) => `/servers/${s}/backups`;

  server.registerTool(
    "backup_list",
    {
      title: "List backups",
      description: "List the server's backups.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "client", "GET", base(args.server), {
            query: { page: args.page, per_page: args.perPage },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "backup_create",
    {
      title: "Create a backup",
      description:
        "Start a new backup. ignored is a newline-separated list of glob patterns to exclude.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        name: z.string().optional(),
        ignored: z.string().optional(),
        is_locked: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "POST", base(args.server), {
          body: { name: args.name, ignored: args.ignored, is_locked: args.is_locked },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "backup_get",
    {
      title: "Get a backup",
      description: "Get details for one backup.",
      inputSchema: { ...panelArg, server: z.string(), backup: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "client", "GET", `${base(args.server)}/${args.backup}`),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "backup_download_url",
    {
      title: "Get a backup download URL",
      description:
        "Return a one-time signed URL to download a backup. Fetch it outside the model context.",
      inputSchema: { ...panelArg, server: z.string(), backup: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(
            panel,
            "client",
            "GET",
            `${base(args.server)}/${args.backup}/download`,
          ),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "backup_restore",
    {
      title: "Restore a backup",
      description: "Restore a backup to the server. truncate wipes existing files first.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        backup: z.string(),
        truncate: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `${base(args.server)}/${args.backup}/restore`, {
          body: { truncate: args.truncate ?? false },
        });
        return ok({ backup: args.backup, restoring: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "backup_toggle_lock",
    {
      title: "Toggle backup lock",
      description: "Lock or unlock a backup (locked backups cannot be deleted or rotated out).",
      inputSchema: { ...panelArg, server: z.string(), backup: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "client", "POST", `${base(args.server)}/${args.backup}/lock`),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "backup_delete",
    {
      title: "Delete a backup",
      description: "Delete a backup from the server.",
      inputSchema: { ...panelArg, server: z.string(), backup: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "DELETE", `${base(args.server)}/${args.backup}`);
        return ok({ backup: args.backup, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
