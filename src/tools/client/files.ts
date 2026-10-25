import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

function renames(args: {
  from?: string;
  to?: string;
  files?: Array<{ from: string; to: string }>;
}): Array<{ from: string; to: string }> {
  if (args.files?.length) return args.files;
  if (args.from && args.to) return [{ from: args.from, to: args.to }];
  throw new Error("give from and to, or files");
}

function modes(args: {
  file?: string;
  mode?: string;
  files?: Array<{ file: string; mode: string }>;
}): Array<{ file: string; mode: string }> {
  if (args.files?.length) return args.files;
  if (args.file && args.mode) return [{ file: args.file, mode: args.mode }];
  throw new Error("give file and mode, or files");
}

export function registerClientFileTools(server: McpServer, registry: PanelRegistry): void {
  const base = (s: string) => `/servers/${s}/files`;

  server.registerTool(
    "files_list",
    {
      title: "List files",
      description: "List files and directories at a path on the server.",
      inputSchema: { ...panelArg, server: z.string(), directory: z.string().optional() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "GET", `${base(args.server)}/list`, {
          query: { directory: args.directory ?? "/" },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_read",
    {
      title: "Read file contents",
      description:
        "Read the raw contents of a file. Use for text/config files; large or binary files are better downloaded.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        file: z.string().describe("Absolute path, e.g. /server.properties"),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const text = await pteroRequest<string>(
          panel,
          "client",
          "GET",
          `${base(args.server)}/contents`,
          {
            query: { file: args.file },
            responseType: "text",
          },
        );
        return ok(text ?? "");
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_write",
    {
      title: "Write file contents",
      description: "Write raw content to a file, creating or overwriting it.",
      inputSchema: { ...panelArg, server: z.string(), file: z.string(), content: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `${base(args.server)}/write`, {
          query: { file: args.file },
          rawBody: args.content,
        });
        return ok({ file: args.file, written: true, bytes: args.content.length });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_rename",
    {
      title: "Rename or move a file",
      description: "Rename or move a file/directory within the server. Paths are relative to root.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        root: z.string().optional().describe("Directory the paths are relative to (default /)."),
        from: z.string().optional().describe("Single rename: current name. Or use files."),
        to: z.string().optional().describe("Single rename: new name. Or use files."),
        files: z
          .array(z.object({ from: z.string(), to: z.string() }))
          .optional()
          .describe("Several renames at once, names relative to root."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "PUT", `${base(args.server)}/rename`, {
          body: { root: args.root ?? "/", files: renames(args) },
        });
        return ok({ from: args.from, to: args.to, renamed: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_copy",
    {
      title: "Copy a file",
      description: "Copy a file or directory. The copy is placed next to the original.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        location: z.string().describe("Absolute path of the file to copy."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `${base(args.server)}/copy`, {
          body: { location: args.location },
        });
        return ok({ location: args.location, copied: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_mkdir",
    {
      title: "Create a directory",
      description: "Create a new folder under a root directory.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        root: z.string().optional(),
        name: z.string(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `${base(args.server)}/create-folder`, {
          body: { root: args.root ?? "/", name: args.name },
        });
        return ok({ root: args.root ?? "/", name: args.name, created: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_delete",
    {
      title: "Delete files",
      description: "Delete one or more files/directories under a root directory.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        root: z.string().optional(),
        files: z.array(z.string()).min(1).describe("Names relative to root."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `${base(args.server)}/delete`, {
          body: { root: args.root ?? "/", files: args.files },
        });
        return ok({ deleted: args.files });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_compress",
    {
      title: "Compress files",
      description: "Create an archive from one or more files/directories under a root.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        root: z.string().optional(),
        files: z.array(z.string()).min(1),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "POST", `${base(args.server)}/compress`, {
          body: { root: args.root ?? "/", files: args.files },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_decompress",
    {
      title: "Decompress an archive",
      description: "Extract an archive file under a root directory.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        root: z.string().optional(),
        file: z.string(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `${base(args.server)}/decompress`, {
          body: { root: args.root ?? "/", file: args.file },
        });
        return ok({ file: args.file, decompressed: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_chmod",
    {
      title: "Change file permissions",
      description: "Set the mode (e.g. 644, 755) of a file under a root directory.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        root: z.string().optional(),
        file: z.string().optional().describe("Single file. Or use files."),
        mode: z.string().optional().describe("Octal mode as a string, e.g. 755, for file."),
        files: z
          .array(z.object({ file: z.string(), mode: z.string() }))
          .optional()
          .describe("Several files at once, names relative to root."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `${base(args.server)}/chmod`, {
          body: { root: args.root ?? "/", files: modes(args) },
        });
        return ok({ updated: modes(args) });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_pull",
    {
      title: "Pull a remote file",
      description: "Download a remote URL directly onto the server.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        url: z.string().url(),
        directory: z.string().optional(),
        filename: z.string().optional(),
        use_header: z
          .boolean()
          .optional()
          .describe("Take the file name from the Content-Disposition header."),
        foreground: z
          .boolean()
          .optional()
          .describe("Wait for the download instead of running it in the background."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "POST", `${base(args.server)}/pull`, {
          body: {
            url: args.url,
            directory: args.directory,
            filename: args.filename,
            use_header: args.use_header,
            foreground: args.foreground,
          },
        });
        return ok({ url: args.url, pulled: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_download_url",
    {
      title: "Get a file download URL",
      description:
        "Return a one-time signed URL to download a file (binary-safe). Fetch it outside the model context.",
      inputSchema: { ...panelArg, server: z.string(), file: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "GET", `${base(args.server)}/download`, {
          query: { file: args.file },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "files_upload_url",
    {
      title: "Get a file upload URL",
      description:
        "Return a one-time signed URL to upload files to the server. directory is appended to the signed URL, because Wings reads the target folder from it and the panel's own response ignores it.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        directory: z
          .string()
          .optional()
          .describe("Target folder, e.g. /plugins. Default is the server root."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest<{ attributes?: { url?: string } }>(
          panel,
          "client",
          "GET",
          `${base(args.server)}/upload`,
        );
        if (args.directory && res.attributes?.url) {
          res.attributes.url += `&directory=${encodeURIComponent(args.directory)}`;
        }
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );
}
