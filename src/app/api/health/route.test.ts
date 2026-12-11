import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const fetchMock = vi.hoisted(() => vi.fn());

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("GET /api/health", () => {
  it("is 200 when the database answers", async () => {
    fetchMock.mockResolvedValue(new Response("true", { status: 200 }));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok", database: "ok" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(fetchMock.mock.calls[0][0]).toBe("https://project.supabase.co/rest/v1/rpc/ping");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST" });
  });

  it.each([
    ["answers with an error", () => fetchMock.mockResolvedValue(new Response("{}", { status: 503 }))],
    ["is refused the call, as when the project is not set up", () => fetchMock.mockResolvedValue(new Response("{\"code\":\"42501\"}", { status: 401 }))],
    ["answers with something other than true", () => fetchMock.mockResolvedValue(new Response("false", { status: 200 }))],
    ["can't be reached", () => fetchMock.mockRejectedValue(new Error("offline"))],
  ])("is 503 when the database %s", async (_label, setUp) => {
    setUp();
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "degraded", database: "unreachable" });
  });

  it("is 200, and says so, when there is no database to check", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok", database: "not-configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("names no key, host or person", async () => {
    fetchMock.mockResolvedValue(new Response("true"));
    const body = JSON.stringify(await (await GET()).json());
    expect(body).not.toContain("supabase.co");
    expect(body).not.toContain("publishable");
  });
});
