import { randomUUID, timingSafeEqual } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import express, { type Request, type Response } from "express";
import type { PanelProfile } from "../config/panels.js";
import { buildServer } from "../server.js";

export interface HttpOptions {
  host: string;
  port: number;
  token?: string;
  path?: string;
}

function rpcError(message: string) {
  return { jsonrpc: "2.0", error: { code: -32000, message }, id: null };
}

function checkBearer(header: string | undefined, token: string): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Streamable HTTP transport. Each MCP session gets its own McpServer (and thus its own
 * PanelRegistry), so the active panel is per session. Saved panels are shared via the config file.
 */
export async function startHttp(opts: HttpOptions): Promise<void> {
  const path = opts.path ?? "/mcp";
  const app = express();
  app.use(express.json({ limit: "4mb" }));

  if (opts.token) {
    const token = opts.token;
    app.use(path, (req: Request, res: Response, next) => {
      if (!checkBearer(req.headers.authorization, token)) {
        res.status(401).json(rpcError("Unauthorized"));
        return;
      }
      next();
    });
  }

  const transports = new Map<string, StreamableHTTPServerTransport>();

  app.post(path, async (req: Request, res: Response) => {
    const header = req.headers["mcp-session-id"];
    const sid = typeof header === "string" ? header : undefined;
    const existing = sid ? transports.get(sid) : undefined;

    let transport: StreamableHTTPServerTransport;
    if (existing) {
      transport = existing;
    } else if (!sid && isInitializeRequest(req.body)) {
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => {
          transports.set(id, transport);
        },
      });
      transport.onclose = () => {
        if (transport.sessionId) transports.delete(transport.sessionId);
      };
      const server = await buildServer(seedFrom(req));
      await server.connect(transport);
    } else {
      res.status(400).json(rpcError("Bad Request: no valid session ID"));
      return;
    }

    await transport.handleRequest(req, res, req.body);
  });

  const handleSession = async (req: Request, res: Response) => {
    const header = req.headers["mcp-session-id"];
    const sid = typeof header === "string" ? header : undefined;
    const transport = sid ? transports.get(sid) : undefined;
    if (!transport) {
      res.status(400).send("Invalid or missing session ID");
      return;
    }
    await transport.handleRequest(req, res);
  };
  app.get(path, handleSession);
  app.delete(path, handleSession);

  const httpServer = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(opts.port, opts.host, () => resolve(s));
  });
  const address = httpServer.address();
  const actualPort = address && typeof address === "object" ? address.port : opts.port;
  process.stderr.write(`mcpdactyl: HTTP listening on http://${opts.host}:${actualPort}${path}\n`);
}

/**
 * Credentials for one session, read from the initialize request.
 *
 * A caller that acts on behalf of different people sends a different key per
 * session rather than per tool call, so the key never appears in a tool
 * argument and therefore never in a model's context or a stored transcript.
 */
function seedFrom(req: Request): PanelProfile | undefined {
  const one = (name: string): string | undefined => {
    const value = req.headers[name];
    return typeof value === "string" && value.length > 0 ? value : undefined;
  };

  const baseUrl = one("x-ptero-base-url");
  const clientKey = one("x-ptero-client-key");
  const applicationKey = one("x-ptero-application-key");

  if (!baseUrl || (!clientKey && !applicationKey)) return undefined;

  return { name: "(session)", baseUrl, clientKey, applicationKey };
}
