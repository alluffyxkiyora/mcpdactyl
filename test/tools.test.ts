import { afterEach, describe, expect, it, vi } from "vitest";
import { registerAdminDatabaseTools } from "../src/tools/application/databases.js";
import { registerAdminNestTools } from "../src/tools/application/nests.js";
import { registerAdminNodeTools } from "../src/tools/application/nodes.js";
import { registerAdminServerTools } from "../src/tools/application/servers.js";
import { registerClientFileTools } from "../src/tools/client/files.js";
import { registerClientScheduleTools } from "../src/tools/client/schedules.js";
import { fakeServer, registryWith, routeFetch } from "./helpers.js";

const profile = {
  name: "p",
  baseUrl: "https://p.example.com",
  clientKey: "ptlc_x",
  applicationKey: "ptla_y",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function tools(version: "1" | "2", ...register: Array<(s: never, r: never) => void>) {
  const { server, tools: map } = fakeServer();
  const { registry } = registryWith({ ...profile, apiVersion: version });
  for (const r of register) r(server, registry as never);
  return map;
}

const run = async (
  map: ReturnType<typeof tools>,
  name: string,
  args: Record<string, unknown> = {},
) => {
  const tool = map.get(name);
  if (!tool) throw new Error(`no tool ${name}`);
  return tool.handler(args);
};

describe("schedules", () => {
  it("updates a task with POST, as the panel routes it", async () => {
    const calls = routeFetch({ "POST /api/client/servers/s1/schedules/9/tasks/4": () => ({}) });
    const map = tools("1", registerClientScheduleTools);
    await run(map, "schedule_task_update", {
      server: "s1",
      schedule: "9",
      task: "4",
      action: "command",
      payload: "say hi",
      time_offset: 5,
      sequence_id: 2,
    });
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.body).toMatchObject({ action: "command", payload: "say hi", sequence_id: 2 });
  });

  it("lets a power or backup task go without a payload", async () => {
    const calls = routeFetch({ "POST /api/client/servers/s1/schedules/9/tasks": () => ({}) });
    const map = tools("1", registerClientScheduleTools);
    const res = await run(map, "schedule_task_create", {
      server: "s1",
      schedule: "9",
      action: "backup",
      time_offset: 0,
    });
    expect(res.isError).toBeUndefined();
    expect(calls[0]?.body).not.toHaveProperty("payload");
  });
});

describe("files", () => {
  it("puts the target folder on the signed upload URL", async () => {
    routeFetch({
      "GET /api/client/servers/s1/files/upload": () => ({
        attributes: { url: "https://wings/up?token=t" },
      }),
    });
    const res = await run(tools("1", registerClientFileTools), "files_upload_url", {
      server: "s1",
      directory: "/plugins",
    });
    expect(JSON.parse(res.content[0]?.text ?? "{}").attributes.url).toBe(
      "https://wings/up?token=t&directory=%2Fplugins",
    );
  });

  it("renames and chmods several files in one call", async () => {
    const calls = routeFetch({
      "PUT /api/client/servers/s1/files/rename": () => new Response(null, { status: 204 }),
      "POST /api/client/servers/s1/files/chmod": () => new Response(null, { status: 204 }),
    });
    const map = tools("1", registerClientFileTools);
    await run(map, "files_rename", {
      server: "s1",
      files: [
        { from: "a", to: "b" },
        { from: "c", to: "d" },
      ],
    });
    await run(map, "files_chmod", {
      server: "s1",
      files: [
        { file: "a", mode: "755" },
        { file: "b", mode: "644" },
      ],
    });
    expect(calls[0]?.body).toEqual({
      root: "/",
      files: [
        { from: "a", to: "b" },
        { from: "c", to: "d" },
      ],
    });
    expect(calls[1]?.body).toEqual({
      root: "/",
      files: [
        { file: "a", mode: "755" },
        { file: "b", mode: "644" },
      ],
    });
  });

  it("still takes a single rename", async () => {
    const calls = routeFetch({
      "PUT /api/client/servers/s1/files/rename": () => new Response(null, { status: 204 }),
    });
    await run(tools("1", registerClientFileTools), "files_rename", {
      server: "s1",
      from: "a",
      to: "b",
    });
    expect(calls[0]?.body).toEqual({ root: "/", files: [{ from: "a", to: "b" }] });
  });
});

describe("Application API", () => {
  it("names the allocation alias the way the panel reads it", async () => {
    const calls = routeFetch({
      "POST /api/application/nodes/3/allocations": () => new Response(null, { status: 204 }),
    });
    await run(tools("1", registerAdminNodeTools), "admin_node_alloc_create", {
      node: 3,
      ip: "10.0.0.1",
      ip_alias: "play.example.com",
      ports: ["25565"],
    });
    expect(calls[0]?.body).toEqual({ ip: "10.0.0.1", alias: "play.example.com", ports: ["25565"] });
  });

  it("creates a server with oom_disabled at the top and the panel choosing the allocation", async () => {
    const calls = routeFetch({ "POST /api/application/servers": () => ({}) });
    const map = tools("2", registerAdminServerTools);
    const res = await run(map, "admin_server_create", {
      name: "s",
      user: 1,
      egg: 5,
      docker_image: "img",
      startup: "run",
      environment: {},
      limits: { memory: 1024, swap: 0, disk: 1024, io: 500, cpu: 100 },
      feature_limits: { databases: 0, allocations: 1, backups: 0 },
      oom_disabled: true,
      deploy: { locations: [1], tags: ["fast"] },
    });
    expect(res.isError).toBeUndefined();
    const body = calls[0]?.body as Record<string, unknown>;
    expect(body.oom_disabled).toBe(true);
    expect(body.deploy).toEqual({ locations: [1], tags: ["fast"] });
    expect(body).not.toHaveProperty("allocation");
    expect(body.limits).not.toHaveProperty("oom_disabled");
  });

  it("asks for an allocation or a deploy block", async () => {
    routeFetch({});
    const res = await run(tools("1", registerAdminServerTools), "admin_server_create", {
      name: "s",
      user: 1,
      egg: 5,
      docker_image: "i",
      startup: "r",
      environment: {},
      limits: { memory: 1, swap: 0, disk: 1, io: 500, cpu: 0 },
      feature_limits: { databases: 0, allocations: 1, backups: 0 },
    });
    expect(res.isError).toBe(true);
  });

  it("no longer offers a database update the panel has no route for", () => {
    expect(tools("1", registerAdminDatabaseTools).has("admin_server_db_update")).toBe(false);
  });
});

describe("eggs and nests across versions", () => {
  const nests = {
    data: [
      {
        attributes: {
          id: 1,
          relationships: { eggs: { data: [{ attributes: { id: 11, nest: 1, name: "Paper" } }] } },
        },
      },
      {
        attributes: {
          id: 2,
          relationships: { eggs: { data: [{ attributes: { id: 22, nest: 2, name: "Rust" } }] } },
        },
      },
    ],
  };

  it("lists every egg on 1.x through the nests, and one nest's eggs by id", async () => {
    const calls = routeFetch({
      "GET /api/application/nests": () => nests,
      "GET /api/application/nests/2/eggs": () => ({ data: [] }),
    });
    const map = tools("1", registerAdminNestTools);
    const all = JSON.parse((await run(map, "admin_egg_list")).content[0]?.text ?? "{}");
    expect(all.data.map((e: { attributes: { id: number } }) => e.attributes.id)).toEqual([11, 22]);
    expect(new URL(calls[0]?.url ?? "").searchParams.get("include")).toBe("eggs");
    await run(map, "admin_egg_list", { nest: 2 });
    expect(calls[1]?.url).toContain("/api/application/nests/2/eggs");
  });

  it("finds the nest of an egg on 1.x when none is given", async () => {
    const calls = routeFetch({
      "GET /api/application/nests": () => nests,
      "GET /api/application/nests/2/eggs/22": () => ({ attributes: { id: 22 } }),
    });
    const res = await run(tools("1", registerAdminNestTools), "admin_egg_get", { egg: 22 });
    expect(res.isError).toBeUndefined();
    expect(calls.at(-1)?.url).toContain("/nests/2/eggs/22");
  });

  it("lists eggs flat on 2.0, with a tag filter", async () => {
    const calls = routeFetch({ "GET /api/application/eggs": () => ({ data: [] }) });
    await run(tools("2", registerAdminNestTools), "admin_egg_list", {
      tag: "minecraft",
      sort: "-name",
    });
    const url = new URL(calls[0]?.url ?? "");
    expect(url.searchParams.get("filter[tag]")).toBe("minecraft");
    expect(url.searchParams.get("sort")).toBe("-name");
  });

  it("maps a nest id to its tag on 2.0", async () => {
    const calls = routeFetch({
      "GET /api/application/tags": () => ({
        data: [
          { attributes: { id: 8, slug: "minecraft", legacy_nest_id: 1 } },
          { attributes: { id: 9, slug: "rust", legacy_nest_id: 2 } },
        ],
      }),
      "GET /api/application/eggs": () => ({ data: [] }),
    });
    await run(tools("2", registerAdminNestTools), "admin_egg_list", { nest: 2 });
    expect(new URL(calls[1]?.url ?? "").searchParams.get("filter[tag]")).toBe("rust");
  });

  it("gets an egg by id alone on 2.0", async () => {
    const calls = routeFetch({ "GET /api/application/eggs/22": () => ({}) });
    await run(tools("2", registerAdminNestTools), "admin_egg_get", { egg: 22 });
    expect(calls[0]?.url).toContain("/api/application/eggs/22");
  });

  it("points a 2.0 panel away from the nest tools", async () => {
    routeFetch({});
    const res = await run(tools("2", registerAdminNestTools), "admin_nest_list");
    expect(res.isError).toBe(true);
    expect(res.content[0]?.text).toMatch(/needs Pterodactyl 1\.x/);
  });
});
