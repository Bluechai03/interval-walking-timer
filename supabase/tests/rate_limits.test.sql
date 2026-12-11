-- Rate limits. Run with scripts/test-db.sh; rolls back at the end.
begin;

create function pg_temp.become(r text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', r)::text, true);
  perform set_config('role', r, true);
end $$;
create function pg_temp.admin() returns void language plpgsql as $$
begin perform set_config('role', 'supabase_admin', true); end $$;
create function pg_temp.fails(sql text, expected text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlerrm not like '%' || expected || '%' then
      raise exception 'FAIL: expected "%" but got "%" for: %', expected, sqlerrm, sql;
    end if;
    return;
  end;
  raise exception 'FAIL: no error (expected "%") for: %', expected, sql;
end $$;

do $$
declare
  ok boolean; n int;
begin
  ---------------------------------------------------------------- only the server may ask
  perform pg_temp.become('anon');
  perform pg_temp.fails($q$select public.take_rate_limit('a', 1, 60)$q$, 'permission denied');
  perform pg_temp.fails($q$select * from public.rate_limits$q$, 'permission denied');
  perform pg_temp.become('authenticated');
  perform pg_temp.fails($q$select public.take_rate_limit('a', 1, 60)$q$, 'permission denied');
  perform pg_temp.fails($q$select * from public.rate_limits$q$, 'permission denied');

  ---------------------------------------------------------------- counting
  perform pg_temp.become('service_role');
  -- three are let through, the fourth is not
  if not (select public.take_rate_limit('push:a', 3, 60)) then raise exception 'FAIL: first request refused'; end if;
  if not (select public.take_rate_limit('push:a', 3, 60)) then raise exception 'FAIL: second request refused'; end if;
  if not (select public.take_rate_limit('push:a', 3, 60)) then raise exception 'FAIL: third request refused'; end if;
  if (select public.take_rate_limit('push:a', 3, 60)) then raise exception 'FAIL: fourth request let through'; end if;
  if (select public.take_rate_limit('push:a', 3, 60)) then raise exception 'FAIL: a refused key got through later in the window'; end if;

  -- another key has its own allowance
  if not (select public.take_rate_limit('push:b', 3, 60)) then raise exception 'FAIL: keys share an allowance'; end if;

  ---------------------------------------------------------------- the window passing
  perform pg_temp.admin();
  update public.rate_limits set window_start = now() - interval '61 seconds' where key = 'push:a';
  perform pg_temp.become('service_role');
  if not (select public.take_rate_limit('push:a', 3, 60)) then raise exception 'FAIL: not let through after the window passed'; end if;
  perform pg_temp.admin();
  select hits into n from public.rate_limits where key = 'push:a';
  if n <> 1 then raise exception 'FAIL: a new window did not start at one (%)', n; end if;
  -- ...and only just before the end of the window it is still held back
  update public.rate_limits set window_start = now() - interval '59 seconds', hits = 3 where key = 'push:a';
  perform pg_temp.become('service_role');
  if (select public.take_rate_limit('push:a', 3, 60)) then raise exception 'FAIL: let through before the window passed'; end if;

  ---------------------------------------------------------------- bad input
  perform pg_temp.fails($q$select public.take_rate_limit('', 1, 60)$q$, 'bad_key');
  perform pg_temp.fails($q$select public.take_rate_limit(null, 1, 60)$q$, 'bad_key');
  perform pg_temp.fails($q$select public.take_rate_limit(repeat('x', 201), 1, 60)$q$, 'bad_key');
  perform pg_temp.fails($q$select public.take_rate_limit('c', 0, 60)$q$, 'bad_limit');
  perform pg_temp.fails($q$select public.take_rate_limit('c', 1, 0)$q$, 'bad_limit');
end $$;

rollback;
