import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logEvent, reportError, scrub } from "./report-error";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const lastError = () => JSON.parse(vi.mocked(console.error).mock.calls.at(-1)![0] as string);

describe("scrub", () => {
  it("blanks web addresses, whatever the scheme, and long tokens", () => {
    expect(scrub("sending to https://web.push.apple.com/wpush/v2/ABCDEF failed")).toBe("sending to [address] failed");
    expect(scrub("key BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM end")).toBe("key [token] end");
    expect(scrub("connect ECONNREFUSED")).toBe("connect ECONNREFUSED");
  });
});

describe("reportError", () => {
  it("writes one JSON line with the event, the details, and the error's name and message", () => {
    reportError("push_test_failed", new TypeError("boom"), { status: 503 });
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(lastError()).toMatchObject({ level: "error", event: "push_test_failed", status: 503, name: "TypeError", message: "boom" });
  });

  it("never lets an address or a key into the line, in the message or the stack", () => {
    const error = new Error("POST https://web.push.apple.com/wpush/v2/private-address failed, key BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u");
    reportError("x", error);
    const line = JSON.stringify(lastError());
    expect(line).not.toContain("private-address");
    expect(line).not.toContain("BNcRdre");
  });

  it("keeps a render error's digest, so it can be matched to Vercel's own record", () => {
    reportError("x", Object.assign(new Error("render"), { digest: "123456" }));
    expect(lastError().digest).toBe("123456");
  });

  it("copes with something thrown that is not an Error, and cuts a long message", () => {
    reportError("x", "plain string");
    expect(lastError()).toMatchObject({ name: "NonError", message: "plain string" });
    reportError("x", new Error("a ".repeat(500)));
    expect(lastError().message.length).toBeLessThanOrEqual(300);
  });

  it("keeps only a few lines of the stack", () => {
    reportError("x", new Error("deep"));
    expect(lastError().stack.split("\n").length).toBeLessThanOrEqual(4);
  });
});

describe("logEvent", () => {
  it("writes a warning line with the details", () => {
    logEvent("push_address_expired", { host: "web.push.apple.com", status: 410 });
    expect(JSON.parse(vi.mocked(console.warn).mock.calls[0][0] as string)).toEqual({
      level: "warn",
      event: "push_address_expired",
      host: "web.push.apple.com",
      status: 410,
    });
  });
});
