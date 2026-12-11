-- ping. Run with scripts/test-db.sh; rolls back at the end.
begin;

create function pg_temp.become(r text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', r)::text, true);
  perform set_config('role', r, true);
end $$;

do $$
begin
  -- anyone with the publishable key, signed in or not, gets an answer
  perform pg_temp.become('anon');
  if not (select public.ping()) then raise exception 'FAIL: anon got no answer'; end if;
  perform pg_temp.become('authenticated');
  if not (select public.ping()) then raise exception 'FAIL: a signed-in guest got no answer'; end if;
  perform pg_temp.become('service_role');
  if not (select public.ping()) then raise exception 'FAIL: the server got no answer'; end if;

  -- and it opens nothing else: the tables stay closed to a stranger
  perform pg_temp.become('anon');
  begin
    perform 1 from public.profiles limit 1;
    raise exception 'FAIL: a stranger can read profiles';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
