-- A call that touches the database and nothing else, for the app's health check and the keep-alive.
-- The health check used to read the profiles table with the publishable key, but anonymous callers have
-- no grant on it (only signed-in guests do), so Postgres answered "permission denied" and the check
-- reported a healthy database as unreachable. This needs no table and exposes nothing.
create function public.ping() returns boolean
language sql stable security invoker set search_path = '' as $$
  select true
$$;

revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated, service_role;
