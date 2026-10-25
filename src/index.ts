import { buildServer } from "./server.js";
import { startHttp } from "./transports/http.js";
import { startStdio } from "./transports/stdio.js";

function flagValue(argv: string[], flag: string): string | undefined {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const useHttp = argv.includes("--http") || process.env.MCPDACTYL_TRANSPORT === "http";

  if (useHttp) {
    const port = Number(flagValue(argv, "--port") ?? process.env.MCPDACTYL_HTTP_PORT ?? 3000);
    const host = flagValue(argv, "--host") ?? process.env.MCPDACTYL_HTTP_HOST ?? "127.0.0.1";
    await startHttp({ host, port, token: process.env.MCPDACTYL_HTTP_TOKEN });
    return;
  }

  const server = await buildServer();
  await startStdio(server);
}

main().catch((err) => {
  const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
  process.stderr.write(`fatal: ${detail}\n`);
  process.exit(1);
});
