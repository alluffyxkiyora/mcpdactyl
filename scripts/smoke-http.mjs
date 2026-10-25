// End-to-end Streamable HTTP smoke test. Spawns the server in --http mode on an OS-assigned port,
// connects over HTTP, lists tools, exercises the panel registry, and checks bearer-token rejection.
// No real panel needed.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

function assert(cond, msg) {
  if (!cond) throw new Error(`assertion failed: ${msg}`);
}

// Start the server on port 0 and resolve the real port it bound to (parsed from its log line).
function startServer(extraEnv) {
  const dir = mkdtempSync(join(tmpdir(), "mcpdactyl-http-"));
  const child = spawn("node", ["dist/index.js", "--http", "--port", "0", "--host", "127.0.0.1"], {
    env: { ...process.env, MCPDACTYL_CONFIG_DIR: dir, ...extraEnv },
    stdio: ["ignore", "ignore", "pipe"],
  });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("server did not start in time")), 10000);
    let buf = "";
    child.stderr.on("data", (b) => {
      buf += b.toString();
      const m = buf.match(/HTTP listening on http:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        resolve(Number(m[1]));
      }
    });
    child.on("exit", (code) => reject(new Error(`server exited early (code ${code})`)));
  });
  return { child, dir, ready };
}

function stop(s) {
  s.child.kill("SIGKILL");
  rmSync(s.dir, { recursive: true, force: true });
}

async function happyPath() {
  const s = startServer({});
  const port = await s.ready;
  const client = new Client({ name: "smoke-http", version: "0.0.0" });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    assert(tools.length >= 60, `full surface over HTTP, got ${tools.length}`);
    for (const n of ["files_read", "backup_create", "schedule_create", "account_get"]) {
      assert(names.includes(n), `tool present over HTTP: ${n}`);
    }

    const add = await client.callTool({
      name: "panel_add",
      arguments: {
        name: "h1",
        baseUrl: "https://panel.example.com",
        clientKey: "ptlc_http123456",
        test: false,
      },
    });
    assert(!add.isError, "panel_add over HTTP ok");

    const list = JSON.parse(
      await client.callTool({ name: "panel_list", arguments: {} }).then((r) => r.content[0].text),
    );
    assert(
      list.count === 1 && list.panels[0].clientKey === "ptlc_…3456",
      "panel persisted + masked over HTTP",
    );
    console.log("http happy path: tools + panel ok");
  } finally {
    await client.close().catch(() => {});
    stop(s);
  }
}

async function authRejection() {
  const s = startServer({ MCPDACTYL_HTTP_TOKEN: "secret-token" });
  const port = await s.ready;
  const client = new Client({ name: "smoke-http-auth", version: "0.0.0" });
  let rejected = false;
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
  } catch {
    rejected = true;
  } finally {
    await client.close().catch(() => {});
    stop(s);
  }
  assert(rejected, "connection without bearer token must be rejected");
  console.log("http auth: unauthenticated connect rejected");
}

try {
  await happyPath();
  await authRejection();
  console.log("SMOKE HTTP OK");
} catch (e) {
  console.error(e);
  process.exit(1);
}
