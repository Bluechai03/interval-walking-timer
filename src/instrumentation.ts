import type { Instrumentation } from "next";
import { reportError } from "./lib/report-error";

// Next calls this for every error that escapes a page, a route or an action on the server. It would
// otherwise reach the log as a bare stack trace. Only the route's pattern is logged, never the URL
// or headers, which can carry a person's data.
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  reportError("request_error", error, { route: context.routePath, kind: context.routeType, method: request.method });
};
