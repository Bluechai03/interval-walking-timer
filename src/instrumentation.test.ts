import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestError } from "./instrumentation";

afterEach(() => vi.restoreAllMocks());

describe("onRequestError", () => {
  it("logs the route's pattern, never the address that was asked for or its headers", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    onRequestError(
      new Error("boom"),
      { path: "/friends/ABCD?token=secret-value", method: "GET", headers: { cookie: "session=secret-cookie" } },
      { routerKind: "App Router", routePath: "/friends/[code]", routeType: "render", revalidateReason: undefined },
    );
    const line = JSON.parse(spy.mock.calls[0][0] as string);
    expect(line).toMatchObject({ event: "request_error", route: "/friends/[code]", kind: "render", method: "GET", message: "boom" });
    expect(JSON.stringify(line)).not.toContain("secret");
    expect(JSON.stringify(line)).not.toContain("ABCD");
  });
});
