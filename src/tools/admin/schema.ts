import { z } from "zod";
import type { JsonSchema } from "./types.js";

const NAME_OK = /^[A-Za-z0-9_.-]{1,64}$/;

function describe<T extends z.ZodTypeAny>(type: T, text?: string): T {
  return text ? (type.describe(text) as T) : type;
}

/** JSON Schema (the resolved subset in types.ts) to zod. */
export function toZod(schema: JsonSchema, description?: string): z.ZodTypeAny {
  const text = description ?? schema.description;
  let type: z.ZodTypeAny;

  const variants = schema.oneOf ?? schema.anyOf;
  if (variants && variants.length > 1) {
    const [a, b, ...rest] = variants.map((v) => toZod(v));
    type = z.union([a as z.ZodTypeAny, b as z.ZodTypeAny, ...(rest as z.ZodTypeAny[])]);
  } else if (variants?.length === 1) {
    type = toZod(variants[0] as JsonSchema);
  } else if (schema.enum && schema.enum.length > 0) {
    const values = schema.enum;
    type = values.every((v) => typeof v === "string")
      ? z.enum(values as [string, ...string[]])
      : z.union(
          values.map((v) => z.literal(v)) as unknown as [
            z.ZodTypeAny,
            z.ZodTypeAny,
            ...z.ZodTypeAny[],
          ],
        );
  } else {
    switch (schema.type) {
      case "integer": {
        let n = z.number().int();
        if (schema.minimum !== undefined) n = n.min(schema.minimum);
        if (schema.maximum !== undefined) n = n.max(schema.maximum);
        type = n;
        break;
      }
      case "number": {
        let n = z.number();
        if (schema.minimum !== undefined) n = n.min(schema.minimum);
        if (schema.maximum !== undefined) n = n.max(schema.maximum);
        type = n;
        break;
      }
      case "boolean":
        type = z.boolean();
        break;
      case "array":
        type = z.array(schema.items ? toZod(schema.items) : z.unknown());
        break;
      case "object":
        type = objectOf(schema);
        break;
      default:
        type = z.string();
    }
  }

  if (schema.nullable) type = type.nullable();
  return describe(type, text);
}

function objectOf(schema: JsonSchema): z.ZodTypeAny {
  const props = schema.properties;
  if (!props || Object.keys(props).length === 0) {
    return z.record(schema.additionalProperties ? toZod(schema.additionalProperties) : z.unknown());
  }
  // Tool input schemas may only carry plain property names; a settings key such as
  // "recaptcha:enabled" has to travel as a free-form object.
  if (!Object.keys(props).every((k) => NAME_OK.test(k))) {
    return z.record(z.unknown()).describe(`Keys: ${Object.keys(props).join(", ")}`);
  }
  return z.object(shapeOf(schema));
}

/** The zod shape for an object schema: required keys as they are, the rest optional. */
export function shapeOf(schema: JsonSchema): Record<string, z.ZodTypeAny> {
  const required = new Set(schema.required ?? []);
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const [key, value] of Object.entries(schema.properties ?? {})) {
    const type = toZod(value);
    shape[key] = required.has(key) ? type : type.optional();
  }
  return shape;
}
