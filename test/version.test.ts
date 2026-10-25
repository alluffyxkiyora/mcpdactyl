import { afterEach, describe, expect, it, vi } from "vitest";
import { detectApiVersion } from "../src/pterodactyl/version.js";
import { VersionGate } from "../src/tools/gate.js";
import { resolveRequiring } from "../src/tools/guard.js";
import { fakeServer, registryWith, routeFetch } from "./helpers.js";

const base = {
  name: "p",
  baseUrl: "https://p.example.com",
  clientKey: "ptlc_x",
  applicationKey: "ptla_y",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("detectApiVersion", () => {
  it("reads a missing /api/admin route as 1.x", async () => {
    routeFetch({});
    expect(await detectApiVersion(base)).toBe("1");
  });

  it("reads an existing route as 2.0, whatever the key may do there", async () => {
    for (const status of [200, 401, 403]) {
      routeFetch({ "GET /api/admin/version": () => new Response("{}", { status }) });
      expect(await detectApiVersion(base)).toBe("2");
    }
  });

  it("falls back to the tags route with only an application key", async () => {
    const calls = routeFetch({ "GET /api/application/tags": () => ({ data: [] }) });
    const v = await detectApiVersion({ ...base, clientKey: undefined });
    expect(v).toBe("2");
    expect(calls[0]?.url).toContain("/api/application/tags");
  });

  it("does not guess from a server error or a network failure", async () => {
    routeFetch({ "GET /api/admin/version": () => new Response("x", { status: 502 }) });
    expect(await detectApiVersion(base)).toBeUndefined();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("down"))),
    );
    expect(await detectApiVersion(base)).toBeUndefined();
  });

  it("has nothing to probe with without a key", async () => {
    routeFetch({});
    expect(
      await detectApiVersion({ ...base, clientKey: undefined, applicationKey: undefined }),
    ).toBeUndefined();
  });
});

describe("PanelRegistry.ensureVersion", () => {
  it("probes once, remembers the answer and writes it to the store", async () => {
    const calls = routeFetch({ "GET /api/admin/version": () => ({}) });
    const { registry, store } = registryWith(base);
    const panel = await registry.resolve({ panel: "p" });
    expect(panel.apiVersion).toBeUndefined();

    expect((await registry.ensureVersion(panel)).apiVersion).toBe("2");
    expect(store.current()[0]?.detectedApiVersion).toBe("2");

    const again = await registry.resolve({ panel: "p" });
    expect(again.apiVersion).toBe("2");
    await registry.ensureVersion(again);
    expect(calls).toHaveLength(1);
  });

  it("never probes a pinned panel", async () => {
    const calls = routeFetch({});
    const { registry } = registryWith({ ...base, apiVersion: "1" });
    const panel = await registry.ensureVersion(await registry.resolve({ panel: "p" }), {
      refresh: true,
    });
    expect(panel.apiVersion).toBe("1");
    expect(calls).toHaveLength(0);
  });

  it("probes again on refresh, for a panel upgraded since it was cached", async () => {
    routeFetch({ "GET /api/admin/version": () => ({}) });
    const { registry } = registryWith({ ...base, detectedApiVersion: "1" });
    const panel = await registry.resolve({ panel: "p" });
    expect(panel.apiVersion).toBe("1");
    expect((await registry.ensureVersion(panel, { refresh: true })).apiVersion).toBe("2");
  });
});

describe("resolveRequiring", () => {
  it("passes when the panel runs the needed version", async () => {
    routeFetch({ "GET /api/admin/version": () => ({}) });
    const { registry } = registryWith(base);
    const panel = await resolveRequiring(registry, { panel: "p" }, "2", "x");
    expect(panel.apiVersion).toBe("2");
  });

  it("explains a mismatch in plain words", async () => {
    routeFetch({});
    const { registry } = registryWith(base);
    await expect(
      resolveRequiring(registry, { panel: "p" }, "2", "adminapi_get_settings"),
    ).rejects.toThrow(
      /adminapi_get_settings needs Pterodactyl 2\.0; panel 'p' runs Pterodactyl 1\.x/,
    );
  });

  it("lets the request through when the version cannot be told", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("down"))),
    );
    const { registry } = registryWith(base);
    const panel = await resolveRequiring(registry, { panel: "p" }, "2", "x");
    expect(panel.apiVersion).toBeUndefined();
  });

  it("re-probes a cached mismatch before refusing", async () => {
    routeFetch({ "GET /api/admin/version": () => ({}) });
    const { registry } = registryWith({ ...base, detectedApiVersion: "1" });
    const panel = await resolveRequiring(registry, { panel: "p" }, "2", "x");
    expect(panel.apiVersion).toBe("2");
  });
});

describe("VersionGate", () => {
  function gated() {
    const { server, tools } = fakeServer();
    const gate = new VersionGate();
    const tracked = gate.track(server);
    for (const name of [
      "server_list",
      "admin_nest_list",
      "admin_tag_list",
      "admin_node_deployable",
      "adminapi_get_settings",
    ]) {
      tracked.registerTool(name, {}, (async () => ({ content: [] })) as never);
    }
    return { gate, on: (n: string) => tools.get(n)?.enabled };
  }

  it("shows the small sets of both versions and hides the Admin API while unknown", () => {
    const { gate, on } = gated();
    gate.apply(undefined);
    expect([
      on("server_list"),
      on("admin_nest_list"),
      on("admin_tag_list"),
      on("adminapi_get_settings"),
    ]).toEqual([true, true, true, false]);
  });

  it("offers nests on 1.x and tags plus the Admin API on 2.0", () => {
    const { gate, on } = gated();
    gate.apply("1");
    expect([
      on("admin_nest_list"),
      on("admin_tag_list"),
      on("admin_node_deployable"),
      on("adminapi_get_settings"),
    ]).toEqual([true, false, false, false]);
    gate.apply("2");
    expect([
      on("admin_nest_list"),
      on("admin_tag_list"),
      on("admin_node_deployable"),
      on("adminapi_get_settings"),
    ]).toEqual([false, true, true, true]);
  });
});
