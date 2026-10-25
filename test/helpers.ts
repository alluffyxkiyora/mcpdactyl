import { vi } from "vitest";
import { type PanelProfile, PanelRegistry, type PanelStore } from "../src/config/panels.js";

export class MemStore implements PanelStore {
  saves = 0;
  constructor(private panels: PanelProfile[] = []) {}
  async load(): Promise<PanelProfile[]> {
    return this.panels.map((p) => ({ ...p }));
  }
  async save(panels: PanelProfile[]): Promise<void> {
    this.saves++;
    this.panels = panels.map((p) => ({ ...p }));
  }
  current(): PanelProfile[] {
    return this.panels;
  }
}

export interface Registered {
  name: string;
  config: { description?: string; inputSchema?: Record<string, unknown> };
  handler: (args: Record<string, unknown>) => Promise<{
    content: Array<{ text: string }>;
    isError?: boolean;
  }>;
  enabled: boolean;
  enable(): void;
  disable(): void;
}

/** Just enough of McpServer to collect what the register* functions add. */
export function fakeServer() {
  const tools = new Map<string, Registered>();
  const server = {
    registerTool(name: string, config: Registered["config"], handler: Registered["handler"]) {
      const tool: Registered = {
        name,
        config,
        handler,
        enabled: true,
        enable() {
          tool.enabled = true;
        },
        disable() {
          tool.enabled = false;
        },
      };
      tools.set(name, tool);
      return tool;
    },
  };
  return { server: server as never, tools };
}

export function registryWith(...panels: PanelProfile[]) {
  const store = new MemStore(panels.map((p, i) => ({ default: i === 0, ...p })));
  return { registry: new PanelRegistry(store), store };
}

export interface Call {
  method: string;
  url: string;
  body?: unknown;
  headers: Record<string, string>;
}

/** Replaces fetch with a router keyed by "METHOD /path"; records every call. */
export function routeFetch(routes: Record<string, (call: Call) => unknown>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const path = new URL(url).pathname;
      const body =
        typeof init.body === "string"
          ? (() => {
              try {
                return JSON.parse(init.body as string);
              } catch {
                return init.body;
              }
            })()
          : init.body;
      const call: Call = {
        method,
        url,
        body,
        headers: (init.headers ?? {}) as Record<string, string>,
      };
      calls.push(call);
      const handler = routes[`${method} ${path}`];
      if (!handler)
        return new Response(JSON.stringify({ errors: [{ code: "NotFound" }] }), { status: 404 });
      const out = handler(call);
      if (out instanceof Response) return out;
      return new Response(JSON.stringify(out), { status: 200 });
    }),
  );
  return calls;
}
