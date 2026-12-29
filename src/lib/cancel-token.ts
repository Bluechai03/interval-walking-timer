import { createHmac, timingSafeEqual } from "node:crypto";

// Makes the token that proves a phone started this run.
export const cancelToken = (runId: string): string => {
  const secret = process.env.CANCEL_TOKEN_SECRET;
  if (!secret) throw new Error("CANCEL_TOKEN_SECRET is not set");
  return createHmac("sha256", secret).update(runId).digest("hex");
  // 1. Read the secret from process.env.CANCEL_TOKEN_SECRET
  // 2. Make an HMAC with "sha256" and the secret, feed in the runId, digest as "hex"
};

// True only when the token is the one cancelToken would make for this run.
export const isValidCancelToken = (runId: string, token: string): boolean => {
  // 1. Make the expected token with cancelToken(runId)
  const expectedToken = cancelToken(runId);
  // 2. Turn both into Buffers (Buffer.from(...))
  const expectedBuffer = Buffer.from(expectedToken);
  const tokenBuffer = Buffer.from(token);
  // 3. If their lengths differ, return false (timingSafeEqual would throw)
  if (expectedBuffer.length !== tokenBuffer.length) {
    return false;
  }
  // 4. Otherwise return timingSafeEqual(...)
  return timingSafeEqual(expectedBuffer, tokenBuffer);
};
