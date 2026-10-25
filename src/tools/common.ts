import { z } from "zod";
import type { InlineCreds } from "../config/panels.js";

/**
 * Whether this process lets a caller name credentials in a tool argument.
 *
 * An argument the model can fill is an argument the model can be talked into
 * filling, and it then sits in the transcript, in the session record and in
 * anything built from them. Where the session already carries its own key — the
 * HTTP transport seeds one from the initialize request — these fields buy
 * nothing and cost that. Sealing is opt-in so the stdio and single-user setups
 * that rely on inline overrides keep working.
 */
export const sealed = process.env.MCPDACTYL_SEALED === "1";

const inlineCreds = {
  baseUrl: z
    .string()
    .url()
    .optional()
    .describe("Inline panel URL override, e.g. https://panel.example.com. Not persisted."),
  clientKey: z
    .string()
    .optional()
    .describe("Inline client API key (ptlc_…) override. Not persisted."),
  applicationKey: z
    .string()
    .optional()
    .describe("Inline application API key (ptla_…) override. Not persisted."),
};

/** Shared input fields for any tool that targets a panel. */
export const panelArg = {
  panel: z
    .string()
    .optional()
    .describe("Name of a saved panel. Omit to use the active or default panel."),
  ...(sealed ? {} : inlineCreds),
};

export function inlineFrom(args: {
  baseUrl?: string;
  clientKey?: string;
  applicationKey?: string;
}): InlineCreds {
  return { baseUrl: args.baseUrl, clientKey: args.clientKey, applicationKey: args.applicationKey };
}

export function ok(data: unknown) {
  const text = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  return { content: [{ type: "text" as const, text }] };
}

export function fail(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return { content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true };
}
