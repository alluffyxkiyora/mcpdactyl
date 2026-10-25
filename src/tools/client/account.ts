import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

export function registerClientAccountTools(server: McpServer, registry: PanelRegistry): void {
  const resolve = (args: {
    panel?: string;
    baseUrl?: string;
    clientKey?: string;
    applicationKey?: string;
  }) => registry.resolve({ panel: args.panel, inline: inlineFrom(args) });

  server.registerTool(
    "account_get",
    {
      title: "Get account",
      description: "Get the authenticated user's account details.",
      inputSchema: { ...panelArg },
    },
    async (args) => {
      try {
        return ok(await pteroRequest(await resolve(args), "client", "GET", "/account"));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_activity",
    {
      title: "Account activity log",
      description: "Get the account activity log.",
      inputSchema: {
        ...panelArg,
        page: z.number().int().positive().optional(),
        perPage: z.number().int().positive().max(100).optional(),
        event: z.string().optional().describe("Filter by event name, e.g. auth:success."),
        sort: z.string().optional().describe("timestamp; prefix - for descending."),
        include: z.string().optional().describe("e.g. actor"),
      },
    },
    async (args) => {
      try {
        return ok(
          await pteroRequest(await resolve(args), "client", "GET", "/account/activity", {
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
    "permissions_list",
    {
      title: "List permission keys",
      description: "List all available subuser permission keys (use with subuser_create).",
      inputSchema: { ...panelArg },
    },
    async (args) => {
      try {
        return ok(await pteroRequest(await resolve(args), "client", "GET", "/permissions"));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_2fa_get",
    {
      title: "Get 2FA setup",
      description: "Get the TOTP secret / QR image URL to enable two-factor authentication.",
      inputSchema: { ...panelArg },
    },
    async (args) => {
      try {
        return ok(await pteroRequest(await resolve(args), "client", "GET", "/account/two-factor"));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_2fa_enable",
    {
      title: "Enable 2FA",
      description:
        "Enable two-factor authentication by confirming a TOTP code. Returns recovery tokens.",
      inputSchema: { ...panelArg, code: z.string().describe("6-digit TOTP code.") },
    },
    async (args) => {
      try {
        return ok(
          await pteroRequest(await resolve(args), "client", "POST", "/account/two-factor", {
            body: { code: args.code },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_2fa_disable",
    {
      title: "Disable 2FA",
      description: "Disable two-factor authentication with the account password.",
      inputSchema: { ...panelArg, password: z.string() },
    },
    async (args) => {
      try {
        await pteroRequest(await resolve(args), "client", "POST", "/account/two-factor/disable", {
          body: { password: args.password },
        });
        return ok({ twoFactor: "disabled" });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_update_email",
    {
      title: "Update email",
      description: "Change the account email. Requires the current password.",
      inputSchema: { ...panelArg, email: z.string().email(), password: z.string() },
    },
    async (args) => {
      try {
        await pteroRequest(await resolve(args), "client", "PUT", "/account/email", {
          body: { email: args.email, password: args.password },
        });
        return ok({ email: args.email, updated: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_update_password",
    {
      title: "Update password",
      description: "Change the account password.",
      inputSchema: {
        ...panelArg,
        current_password: z.string(),
        password: z.string(),
        password_confirmation: z.string(),
      },
    },
    async (args) => {
      try {
        await pteroRequest(await resolve(args), "client", "PUT", "/account/password", {
          body: {
            current_password: args.current_password,
            password: args.password,
            password_confirmation: args.password_confirmation,
          },
        });
        return ok({ password: "updated" });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_apikey_list",
    {
      title: "List API keys",
      description: "List the account's client API keys.",
      inputSchema: { ...panelArg },
    },
    async (args) => {
      try {
        return ok(await pteroRequest(await resolve(args), "client", "GET", "/account/api-keys"));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_apikey_create",
    {
      title: "Create API key",
      description: "Create a new client API key. The secret is only returned once.",
      inputSchema: {
        ...panelArg,
        description: z.string(),
        allowed_ips: z.array(z.string()).optional().describe("Optional IP allowlist."),
      },
    },
    async (args) => {
      try {
        return ok(
          await pteroRequest(await resolve(args), "client", "POST", "/account/api-keys", {
            body: { description: args.description, allowed_ips: args.allowed_ips ?? [] },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_apikey_delete",
    {
      title: "Delete API key",
      description: "Revoke a client API key by its identifier.",
      inputSchema: { ...panelArg, identifier: z.string() },
    },
    async (args) => {
      try {
        await pteroRequest(
          await resolve(args),
          "client",
          "DELETE",
          `/account/api-keys/${args.identifier}`,
        );
        return ok({ identifier: args.identifier, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_sshkey_list",
    {
      title: "List SSH keys",
      description: "List the account's SSH keys.",
      inputSchema: { ...panelArg },
    },
    async (args) => {
      try {
        return ok(await pteroRequest(await resolve(args), "client", "GET", "/account/ssh-keys"));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_sshkey_create",
    {
      title: "Add SSH key",
      description: "Add an SSH public key to the account.",
      inputSchema: { ...panelArg, name: z.string(), public_key: z.string() },
    },
    async (args) => {
      try {
        return ok(
          await pteroRequest(await resolve(args), "client", "POST", "/account/ssh-keys", {
            body: { name: args.name, public_key: args.public_key },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "account_sshkey_remove",
    {
      title: "Remove SSH key",
      description: "Remove an SSH key from the account by fingerprint.",
      inputSchema: { ...panelArg, fingerprint: z.string() },
    },
    async (args) => {
      try {
        await pteroRequest(await resolve(args), "client", "POST", "/account/ssh-keys/remove", {
          body: { fingerprint: args.fingerprint },
        });
        return ok({ fingerprint: args.fingerprint, removed: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
