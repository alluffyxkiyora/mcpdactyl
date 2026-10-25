/** The slice of OpenAPI the Admin API tools need, with every $ref already resolved. */
export interface JsonSchema {
  type?: string;
  enum?: Array<string | number | boolean>;
  format?: string;
  nullable?: boolean;
  description?: string;
  minimum?: number;
  maximum?: number;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  additionalProperties?: JsonSchema;
  oneOf?: JsonSchema[];
  anyOf?: JsonSchema[];
}

export interface AdminOp {
  tool: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Relative to /api/admin. */
  path: string;
  description: string;
  pathParams: Array<{ name: string; arg: string; type: string; description?: string }>;
  query?: Array<{
    name: string;
    arg: string;
    schema: JsonSchema;
    description?: string;
    required?: boolean;
  }>;
  body?: {
    kind: "json" | "form";
    required: boolean;
    schema: JsonSchema;
    /** Set when the body has keys no tool schema may carry; the whole body is then one argument. */
    wrapped?: string;
  };
}
