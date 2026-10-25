import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResolvedPanel } from "../src/config/panels.js";
import { pteroRequest } from "../src/pterodactyl/client.js";

const panel: ResolvedPanel = {
  name: "t",
  baseUrl: "https://p.example.com",
  clientKey: "ptlc_x",
  applicationKey: "ptla_y",
  ephemeral: false,
};

function mockFetch(impl: (url: string, init: RequestInit) => Promise<Response>) {
  const fn = vi.fn(impl);
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("pteroRequest", () => {
  it("sets auth + accept headers and parses JSON", async () => {
    const f = mockFetch(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    const res = await pteroRequest(panel, "client", "GET", "/servers");
    expect(res).toEqual({ ok: 1 });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://p.example.com/api/client/servers");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer ptlc_x");
    expect(headers.Accept).toBe("Application/vnd.pterodactyl.v1+json");
  });

  it("builds query, joins arrays, drops undefined", async () => {
    const f = mockFetch(async () => new Response("{}", { status: 200 }));
    await pteroRequest(panel, "application", "GET", "/users", {
      query: { page: 2, include: ["a", "b"], skip: undefined, "filter[email]": "z@x" },
    });
    const url = (f.mock.calls[0] as [string])[0];
    expect(url).toContain("/api/application/users?");
    expect(url).toContain("page=2");
    expect(url).toContain("include=a%2Cb");
    expect(url).not.toContain("skip=");
    expect(url).toContain("filter%5Bemail%5D=z%40x");
  });

  it("uses the application key for application requests", async () => {
    const f = mockFetch(async () => new Response("{}", { status: 200 }));
    await pteroRequest(panel, "application", "GET", "/x");
    const headers = (f.mock.calls[0] as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer ptla_y");
  });

  it("throws a clear error when the needed key type is missing", async () => {
    await expect(
      pteroRequest({ ...panel, applicationKey: undefined }, "application", "GET", "/x"),
    ).rejects.toThrow(/no application API key/);
  });

  it("sends a JSON body with content-type", async () => {
    const f = mockFetch(async () => new Response("{}", { status: 200 }));
    await pteroRequest(panel, "client", "POST", "/x", { body: { a: 1 } });
    const init = (f.mock.calls[0] as [string, RequestInit])[1];
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ a: 1 }));
  });

  it("sends a raw body and returns text when responseType is text", async () => {
    const f = mockFetch(async () => new Response("contents", { status: 200 }));
    const res = await pteroRequest(panel, "client", "POST", "/files/write", {
      query: { file: "/a.txt" },
      rawBody: "hello",
      responseType: "text",
    });
    const init = (f.mock.calls[0] as [string, RequestInit])[1];
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("text/plain");
    expect(init.body).toBe("hello");
    expect(res).toBe("contents");
  });

  it("returns undefined on 204", async () => {
    mockFetch(async () => new Response(null, { status: 204 }));
    const res = await pteroRequest(panel, "client", "POST", "/x", { body: {} });
    expect(res).toBeUndefined();
  });

  it("maps an error body to PteroApiError", async () => {
    mockFetch(
      async () =>
        new Response(JSON.stringify({ errors: [{ code: "X", status: "404", detail: "nope" }] }), {
          status: 404,
        }),
    );
    await expect(pteroRequest(panel, "client", "GET", "/x")).rejects.toMatchObject({
      status: 404,
      message: "nope",
    });
  });

  it("retries on 429 then succeeds", async () => {
    vi.useFakeTimers();
    let n = 0;
    mockFetch(async () => {
      n += 1;
      return n === 1
        ? new Response("{}", { status: 429, headers: { "Retry-After": "1" } })
        : new Response(JSON.stringify({ ok: 1 }), { status: 200 });
    });
    const p = pteroRequest(panel, "client", "GET", "/x");
    await vi.runAllTimersAsync();
    await expect(p).resolves.toEqual({ ok: 1 });
    expect(n).toBe(2);
  });
});
