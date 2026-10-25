import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerClientSubuserTools(server: McpServer, registry: PanelRegistry): void {
  const base = (s: string) => `/servers/${s}/users`;

  server.registerTool(
    "subuser_list",
    {
      title: "List subusers",
      description: "List users with access to the server.",
      inputSchema: { ...panelArg, server: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(await pteroRequest(panel, "client", "GET", base(args.server)));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "subuser_get",
    {
      title: "Get a subuser",
      description: "Get one subuser and their permissions.",
      inputSchema: { ...panelArg, server: z.string(), user: z.string().describe("Subuser UUID.") },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(await pteroRequest(panel, "client", "GET", `${base(args.server)}/${args.user}`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "subuser_create",
    {
      title: "Invite a subuser",
      description:
        "Add a user to the server by email with a set of permission keys (see permissions_list).",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        email: z.string().email(),
        permissions: z.array(z.string()).min(1),
        denyfiles: z
          .array(z.string())
          .optional()
          .describe(
            "SFTP-permissions addon: paths this subuser may not see or touch. Anything absent " +
              "from the list stays readable, so treat it as a blocklist and keep it complete.",
          ),
        hidefiles: z
          .boolean()
          .optional()
          .describe(
            "SFTP-permissions addon: hide the denied paths outright instead of only blocking them.",
          ),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "POST", base(args.server), {
          body: {
            email: args.email,
            permissions: args.permissions,
            denyfiles: args.denyfiles,
            hidefiles: args.hidefiles,
          },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "subuser_update",
    {
      title: "Update subuser permissions",
      description: "Replace a subuser's permission set.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        user: z.string(),
        permissions: z.array(z.string()).min(1),
        denyfiles: z
          .array(z.string())
          .optional()
          .describe(
            "SFTP-permissions addon: paths this subuser may not see or touch. Anything absent " +
              "from the list stays readable, so treat it as a blocklist and keep it complete.",
          ),
        hidefiles: z
          .boolean()
          .optional()
          .describe(
            "SFTP-permissions addon: hide the denied paths outright instead of only blocking them.",
          ),
        extra: z
          .record(z.unknown())
          .optional()
          .describe(
            "Extra body fields merged into the request verbatim. Modified panels add their own " +
              "subuser fields whose request names do not always match the ones the API returns; " +
              "this is how to reach them without another deploy.",
          ),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.user}`,
          {
            body: {
              permissions: args.permissions,
              denyfiles: args.denyfiles,
              hidefiles: args.hidefiles,
              ...(args.extra ?? {}),
            },
          },
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "subuser_set_files",
    {
      title: "Set a subuser's file blocklist",
      description:
        "Set which files and directories a subuser may not touch, on panels carrying the " +
        "sftp-permissions addon. This is a route of its own: the fields are read back by " +
        "subuser_list but sending them to subuser_update does nothing. Patterns are gitignore " +
        "syntax, matched by wings — '*.jar' matches at any depth, a trailing slash means a " +
        "directory, and '!' re-allows a path. Note that wings anchors every negation to the " +
        "server root, so an exception has to name its full path: '!/plugins/AxVaults/messages.yml' " +
        "works where '!*/messages.yml' does not. A root admin bypasses the list entirely.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        user: z.string().describe("Subuser uuid, from subuser_list."),
        denyfiles: z
          .array(z.string())
          .describe("Blocked patterns. Pass an empty array to clear the list."),
        hidefiles: z
          .boolean()
          .describe("True hides the blocked paths from listings; false only refuses access."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.user}/files`,
          {
            body: { denyfiles: args.denyfiles, hidefiles: args.hidefiles },
          },
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "subuser_delete",
    {
      title: "Remove a subuser",
      description: "Remove a user's access to the server.",
      inputSchema: { ...panelArg, server: z.string(), user: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "DELETE", `${base(args.server)}/${args.user}`);
        return ok({ user: args.user, removed: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
