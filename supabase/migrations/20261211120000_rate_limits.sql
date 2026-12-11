-- Rate limits that hold across servers. The push routes run on many short-lived server
-- instances, so a counter kept in one instance's memory only slows a loop down. This keeps
-- the count in the database instead.
--
-- It is a fixed window: a key may be let through `p_max` times in each window of
-- `p_window_seconds`, counted from its first request. A burst right at the edge of two windows
-- can therefore get through twice over; that is fine for stopping a loop.
--
-- Only the server may call it, with the service role. Nobody holding the publishable key can
-- read the table or spend someone else's allowance.
create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 0
);
alter table public.rate_limits enable row level security;
-- No policies and no grants: not readable or writable through the API at all.

create function public.take_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  current_hits int;
begin
  if p_key is null or p_key = '' or length(p_key) > 200 then raise exception 'bad_key'; end if;
  if p_max < 1 or p_window_seconds < 1 then raise exception 'bad_limit'; end if;

  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case when r.window_start + make_interval(secs => p_window_seconds) <= now() then now() else r.window_start end,
    hits = case when r.window_start + make_interval(secs => p_window_seconds) <= now() then 1 else r.hits + 1 end
  returning hits into current_hits;

  -- Now and then, forget keys that have not been seen for a day, so the table does not grow forever.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return current_hits <= p_max;
end $$;

revoke execute on function public.take_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.take_rate_limit(text, int, int) to service_role;
