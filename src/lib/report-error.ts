// What the server writes to its log when something goes wrong, in one shape, so it can be found with
// one search in Vercel's logs: every line is a JSON object with an `event` name. Server side only.
//
// Nothing here may carry a person's data. A push address is a secret that lets anyone send to a
// phone, so what is logged is the event, the route, a status, and an error's name and message with
// every web address and long token blanked out. Callers pass only values they know to be safe.

type Detail = string | number | boolean | undefined;

const MAX_MESSAGE = 300;
const MAX_STACK_LINES = 4;

// Blanks web addresses (a push address is one) and long runs of token-like characters (keys).
export const scrub = (text: string): string =>
  text
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[address]")
    .replace(/[A-Za-z0-9_\-+/=]{32,}/g, "[token]");

// A stack is file paths, which are long and contain slashes, so only addresses and token-like runs
// without a slash are blanked in one. A key never appears in a stack frame.
const scrubStack = (text: string): string =>
  text.replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[address]").replace(/[A-Za-z0-9_\-+=]{40,}/g, "[token]");

const describe = (error: unknown): Record<string, string> => {
  if (error instanceof Error) {
    const out: Record<string, string> = { name: error.name, message: scrub(error.message).slice(0, MAX_MESSAGE) };
    const digest = (error as { digest?: unknown }).digest;
    if (typeof digest === "string") out.digest = digest;
    if (error.stack) out.stack = scrubStack(error.stack.split("\n").slice(1, 1 + MAX_STACK_LINES).join("\n"));
    return out;
  }
  return { name: "NonError", message: scrub(String(error)).slice(0, MAX_MESSAGE) };
};

// A failure: something that should not have happened.
export const reportError = (event: string, error: unknown, details: Record<string, Detail> = {}) => {
  console.error(JSON.stringify({ level: "error", event, ...details, ...describe(error) }));
};

// Something worth a trace that is not a failure, such as a phone's reminder address having expired.
export const logEvent = (event: string, details: Record<string, Detail> = {}) => {
  console.warn(JSON.stringify({ level: "warn", event, ...details }));
};
