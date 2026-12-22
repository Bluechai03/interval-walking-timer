import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientAddress, createDurableRateLimit } from "./durable-rate-limit";

const fetchMock = vi.hoisted(() => vi.fn());

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

const answer = (body: unknown, status = 200) => fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
const limit = () => createDurableRateLimit({ name: "demo", max: 2, windowSeconds: 60 });

describe("createDurableRateLimit", () => {
  it("asks the database, with the key hashed and the secret key sent only to Supabase", async () => {
    answer(true);
    expect(await limit().allow("https://web.push.apple.com/private-address")).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://project.supabase.co/rest/v1/rpc/take_rate_limit");
    expect(init.headers).toMatchObject({ apikey: "secret-key", Authorization: "Bearer secret-key" });
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ p_max: 2, p_window_seconds: 60 });
    expect(body.p_key).toMatch(/^demo:[0-9a-f]{32}$/);
    expect(init.body).not.toContain("private-address");
  });

  it("gives the same key for the same thing and a different one for another", async () => {
    answer(true);
    const l = limit();
    await l.allow("a");
    await l.allow("a");
    await l.allow("b");
    const keys = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).p_key);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("passes on the database's answer, including a refusal", async () => {
    answer(false);
    expect(await limit().allow("a")).toBe(false);
  });

  it("counts in memory when the secret key is not set", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    const l = limit();
    expect([await l.allow("a"), await l.allow("a"), await l.allow("a")]).toEqual([true, true, false]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["SUPABASE_SECRET_KEY", "NEXT_PUBLIC_SUPABASE_URL"])("says once in the log that %s is missing, not on every call", async (missing) => {
    vi.stubEnv(missing, "");
    const l = limit();
    await l.allow("https://web.push.apple.com/private-address");
    await l.allow("https://web.push.apple.com/private-address");
    const lines = vi.mocked(console.error).mock.calls.map(([line]) => JSON.parse(line as string));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: "error", event: "rate_limit_not_configured", limit: "demo", message: `${missing} is not set` });
    expect(JSON.stringify(lines)).not.toContain("private-address");
    expect(JSON.stringify(lines)).not.toContain("secret-key");
  });

  it.each([
    ["an error status", () => fetchMock.mockResolvedValue(new Response("{}", { status: 500 }))],
    ["a network failure", () => fetchMock.mockRejectedValue(new Error("offline"))],
    ["an answer that is not true or false", () => answer({ nope: 1 })],
  ])("counts in memory instead of failing when the database gives %s", async (_label, setUp) => {
    setUp();
    const l = limit();
    expect([await l.allow("a"), await l.allow("a"), await l.allow("a")]).toEqual([true, true, false]);
  });

  it("logs what went wrong without the key or the address", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await limit().allow("https://web.push.apple.com/private-address");
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain("rate_limit_database_unavailable");
    expect(logged).toContain("offline");
    expect(logged).not.toContain("private-address");
    expect(logged).not.toContain("secret-key");
  });
});

describe("clientAddress", () => {
  const from = (headers: Record<string, string>) => clientAddress(new Request("http://localhost", { headers }));

  it("is the first address in X-Forwarded-For", () => {
    expect(from({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })).toBe("203.0.113.7");
  });

  it("is 'unknown' when there is none", () => {
    expect(from({})).toBe("unknown");
  });
});
