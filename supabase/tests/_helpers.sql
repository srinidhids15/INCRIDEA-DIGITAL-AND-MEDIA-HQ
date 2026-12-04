-- Shared helpers for the RLS tests. Prepended to each test file by run.sh (session-local pg_temp functions).

-- Act as a user for the rest of the transaction (or until the next call).
create function pg_temp.act_as(p_email text) returns void language plpgsql as $$
declare v_id uuid;
begin
  reset role;
  select id into v_id from public.profiles where email = p_email;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_id, 'email', p_email, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

create function pg_temp.ok(label text, cond boolean) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;

-- Run a statement and return how many rows it changed.
create function pg_temp.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin execute stmt; get diagnostics n = row_count; return n; end $$;

-- Expect a statement to be refused (RLS violation, privilege error, or zero rows changed).
create function pg_temp.refused(label text, stmt text) returns void language plpgsql as $$
declare n int;
begin
  begin
    execute stmt;
    get diagnostics n = row_count;
    if n > 0 then raise exception 'FAIL: % (was allowed, % rows)', label, n; end if;
  exception
    when insufficient_privilege or check_violation or unique_violation or foreign_key_violation or raise_exception then null;
    when others then
      if sqlerrm like 'FAIL:%' then raise; end if;
      if sqlstate <> '42501' then raise exception 'FAIL: % (unexpected error %: %)', label, sqlstate, sqlerrm; end if;
  end;
  raise notice 'PASS: % (refused)', label;
end $$;

