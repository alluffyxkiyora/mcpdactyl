import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, ok, panelArg } from "../common.js";
import { resolveRequiring } from "../guard.js";
import { ADMIN_OPS } from "./definitions.js";
import { shapeOf, toZod } from "./schema.js";
import type { AdminOp, JsonSchema } from "./types.js";

type Args = Record<string, unknown> & {
  panel?: string;
  baseUrl?: string;
  clientKey?: string;
  applicationKey?: string;
};

function inputSchemaOf(op: AdminOp): Record<string, z.ZodTypeAny> {
  const shape: Record<string, z.ZodTypeAny> = { ...panelArg };
  for (const p of op.pathParams) {
    const base = p.type === "integer" ? z.number().int() : z.string();
    shape[p.arg] = p.description ? base.describe(p.description) : base;
  }
  for (const q of op.query ?? []) {
    const type = toZod(q.schema, q.description);
    shape[q.arg] = q.required ? type : type.optional();
  }
  const body = op.body;
  if (body) {
    if (body.wrapped) {
      const type = z
        .record(z.unknown())
        .describe(`Request body. Keys: ${Object.keys(body.schema.properties ?? {}).join(", ")}`);
      shape[body.wrapped] = body.required ? type : type.optional();
    } else {
      for (const [key, value] of Object.entries(shapeOf(body.schema))) {
        shape[key] = isFile(body.schema.properties?.[key])
          ? value.describe("File content: base64, or the JSON text itself for an egg file.")
          : value;
      }
    }
  }
  return shape;
}

const isFile = (schema?: JsonSchema): boolean => schema?.format === "binary";

function pathOf(op: AdminOp, args: Args): string {
  return op.pathParams.reduce(
    (path, p) => path.replace(`{${p.name}}`, encodeURIComponent(String(args[p.arg]))),
    op.path,
  );
}

function queryOf(op: AdminOp, args: Args): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const q of op.query ?? []) {
    const value = args[q.arg];
    if (value === undefined || value === null) continue;
    out[q.name] = Array.isArray(value) ? value.join(",") : String(value);
  }
  return out;
}

function bytesOf(content: string): { blob: Blob; name: string } {
  const text = content.trimStart();
  if (text.startsWith("{") || text.startsWith("[")) {
    return { blob: new Blob([content], { type: "application/json" }), name: "egg.json" };
  }
  const binary = atob(content.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { blob: new Blob([bytes], { type: "application/zip" }), name: "extension.zip" };
}

function formOf(op: AdminOp, args: Args): FormData {
  const form = new FormData();
  const props = op.body?.schema.properties ?? {};
  for (const [key, schema] of Object.entries(props)) {
    const value = args[key];
    if (value === undefined || value === null) continue;
    if (isFile(schema)) {
      const { blob, name } = bytesOf(String(value));
      form.append(key, blob, name);
    } else if (typeof value === "boolean") {
      form.append(key, value ? "1" : "0");
    } else {
      form.append(key, typeof value === "object" ? JSON.stringify(value) : String(value));
    }
  }
  return form;
}

function jsonOf(op: AdminOp, args: Args): Record<string, unknown> | undefined {
  const body = op.body;
  if (!body) return undefined;
  if (body.wrapped) return (args[body.wrapped] as Record<string, unknown> | undefined) ?? {};
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(body.schema.properties ?? {})) {
    if (args[key] !== undefined) out[key] = args[key];
  }
  return out;
}

/**
 * The Pterodactyl 2.0 Admin API, one tool per operation, generated from the OpenAPI document.
 * Needs a root administrator's client key (ptlc_) and a 2.0 panel.
 */
export function registerAdminApiTools(server: McpServer, registry: PanelRegistry): void {
  for (const op of ADMIN_OPS) {
    server.registerTool(
      op.tool,
      {
        title: op.description.split(". ")[0] ?? op.tool,
        description: `${op.description} [2.0 Admin API, root admin client key]`,
        inputSchema: inputSchemaOf(op),
        annotations: {
          readOnlyHint: op.method === "GET",
          destructiveHint: op.method === "DELETE",
        },
      },
      async (args: Args) => {
        try {
          const panel = await resolveRequiring(registry, args, "2", op.tool);
          const res = await pteroRequest(panel, "admin", op.method, pathOf(op, args), {
            query: queryOf(op, args),
            ...(op.body?.kind === "form"
              ? { formData: formOf(op, args) }
              : { body: jsonOf(op, args) }),
          });
          return ok(res ?? { done: true });
        } catch (e) {
          return fail(e);
        }
      },
    );
  }
}
