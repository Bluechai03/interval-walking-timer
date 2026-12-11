export const runtime = "nodejs";
// Never cached: a monitor must see the state now.
export const dynamic = "force-dynamic";

const DATABASE_TIMEOUT_MS = 3000;

type DatabaseState = "ok" | "unreachable" | "not-configured";

// A read from the table the keep-alive workflow reads, with the publishable key. Row level security
// means an anonymous caller gets no rows back; a 200 is the database answering.
const checkDatabase = async (): Promise<DatabaseState> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return "not-configured";
  try {
    const response = await fetch(`${url}/rest/v1/profiles?select=id&limit=1`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(DATABASE_TIMEOUT_MS),
      cache: "no-store",
    });
    return response.ok ? "ok" : "unreachable";
  } catch {
    return "unreachable";
  }
};

// For an uptime checker: 200 when the app is up and the database it needs answers, 503 when the database
// does not. Walks with friends need the database; the solo timer and the reminders do not, so a database
// that is "not-configured" is reported but still counts as up. Nothing here names a key, a host or a person.
export async function GET() {
  const database = await checkDatabase();
  const status = database === "unreachable" ? "degraded" : "ok";
  return Response.json(
    { status, database, time: new Date().toISOString() },
    { status: status === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
