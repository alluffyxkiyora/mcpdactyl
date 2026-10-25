import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import WebSocket from "ws";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

interface WsToken {
  data: { token: string; socket: string };
}

/**
 * Connect to the Wings console WebSocket, replay recent output and capture live output for a
 * bounded window, then return it. MCP cannot stream, so this is a one-shot tail.
 */
function tailConsole(
  socketUrl: string,
  token: string,
  origin: string,
  durationMs: number,
  maxLines: number,
): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const lines: string[] = [];
    const ws = new WebSocket(socketUrl, { headers: { Origin: origin }, handshakeTimeout: 10_000 });
    let settled = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(lines);
    };

    const timer = setTimeout(() => finish(), durationMs);

    ws.on("open", () => ws.send(JSON.stringify({ event: "auth", args: [token] })));
    ws.on("message", (raw) => {
      let msg: { event?: string; args?: unknown[] };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      switch (msg.event) {
        case "auth success":
          ws.send(JSON.stringify({ event: "send logs", args: [null] }));
          break;
        case "console output": {
          const line = msg.args?.[0];
          if (typeof line === "string") lines.push(line);
          if (lines.length >= maxLines) finish();
          break;
        }
        case "jwt error":
        case "token expired":
          finish(new Error(`websocket auth failed: ${String(msg.args?.[0] ?? msg.event)}`));
          break;
      }
    });
    ws.on("error", (e) => finish(e instanceof Error ? e : new Error(String(e))));
    ws.on("close", (code) => {
      if (lines.length === 0 && code !== 1000 && code !== 1005) {
        finish(new Error(`websocket closed early (code ${code})`));
      } else {
        finish();
      }
    });
  });
}

export function registerClientConsoleTools(server: McpServer, registry: PanelRegistry): void {
  server.registerTool(
    "server_console_tail",
    {
      title: "Tail server console",
      description:
        "Open the console WebSocket, replay recent output and collect live output for a few seconds, then return it as text. The server should be running.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        seconds: z.number().int().min(1).max(30).optional().describe("Capture window (default 5)."),
        maxLines: z
          .number()
          .int()
          .min(1)
          .max(1000)
          .optional()
          .describe("Stop after this many lines (default 200)."),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const tok = await pteroRequest<WsToken>(
          panel,
          "client",
          "GET",
          `/servers/${args.server}/websocket`,
        );
        const lines = await tailConsole(
          tok.data.socket,
          tok.data.token,
          panel.baseUrl,
          (args.seconds ?? 5) * 1000,
          args.maxLines ?? 200,
        );
        return ok({ server: args.server, lineCount: lines.length, output: lines.join("\n") });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
