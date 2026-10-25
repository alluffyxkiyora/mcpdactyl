import { afterEach, describe, expect, it, vi } from "vitest";
import { PanelRegistry, type PanelProfile, type PanelStore } from "../src/config/panels.js";

class MemStore implements PanelStore {
  private panels: PanelProfile[] = [];
  async load(): Promise<PanelProfile[]> {
    return this.panels.map((p) => ({ ...p }));
  }
  async save(panels: PanelProfile[]): Promise<void> {
    this.panels = panels.map((p) => ({ ...p }));
  }
}

/** The tool names one freshly-loaded module graph registers, at the given setting. */
async function registered(seal: string | undefined): Promise<string[]> {
  vi.resetModules();
  if (seal === undefined) delete process.env.MCPDACTYL_SEALED;
  else process.env.MCPDACTYL_SEALED = seal;

  const { registerPanelTools } = await import("../src/tools/panels.js");
  const names: string[] = [];
  const server = { registerTool: (name: string) => names.push(name) };

  registerPanelTools(server as never, new PanelRegistry(new MemStore()));

  return names;
}

async function argFields(seal: string | undefined): Promise<string[]> {
  vi.resetModules();
  if (seal === undefined) delete process.env.MCPDACTYL_SEALED;
  else process.env.MCPDACTYL_SEALED = seal;

  const { panelArg } = await import("../src/tools/common.js");

  return Object.keys(panelArg);
}

afterEach(() => {
  delete process.env.MCPDACTYL_SEALED;
});

describe("a sealed process", () => {
  it("does not offer the model a field to put a key in", async () => {
    const fields = await argFields("1");

    expect(fields).toEqual(["panel"]);
    expect(fields).not.toContain("clientKey");
    expect(fields).not.toContain("applicationKey");
  });

  it("keeps the inline overrides when it is not sealed", async () => {
    const fields = await argFields(undefined);

    expect(fields).toContain("clientKey");
    expect(fields).toContain("applicationKey");
    expect(fields).toContain("baseUrl");
  });

  it("registers no tool that hands over or switches a key", async () => {
    const names = await registered("1");

    expect(names).not.toContain("panel_add");
    expect(names).not.toContain("panel_remove");
    expect(names).not.toContain("panel_use");
  });

  it("still reports what it is pointed at", async () => {
    const names = await registered("1");

    expect(names).toContain("panel_list");
    expect(names).toContain("panel_test");
  });

  it("registers the full set when it is not sealed", async () => {
    const names = await registered(undefined);

    expect(names).toEqual(
      expect.arrayContaining(["panel_add", "panel_list", "panel_remove", "panel_use", "panel_test"]),
    );
  });
});
