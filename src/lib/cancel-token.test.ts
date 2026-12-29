import { beforeAll, describe, expect, it } from "vitest";
import { cancelToken, isValidCancelToken } from "./cancel-token";

beforeAll(() => {
  process.env.CANCEL_TOKEN_SECRET = "test-secret";
});

describe("cancel tokens", () => {
  it("gives the same token for the same run id", () => {
    expect(cancelToken("run-1")).toBe(cancelToken("run-1"));
  });

  it("gives a different token for a different run id", () => {
    expect(cancelToken("run-1")).not.toBe(cancelToken("run-2"));
  });

  it("validates the correct token", () => {
    const token = cancelToken("run-1");
    expect(isValidCancelToken("run-1", token)).toBe(true);
  });

  it("rejects a token that is too short", () => {
    expect(isValidCancelToken("run-1", "nope")).toBe(false);
  });

  it("invalidates a token made for a different run id", () => {
    const token = cancelToken("run-2");
    expect(isValidCancelToken("run-1", token)).toBe(false);
  });
});
