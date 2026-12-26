-- A post's result shows soon after its time (Trevor, 2026-12-26: "I want a
-- status for past posts"): Buffer is read about five minutes after it, then
-- every ten until it answers, for an hour; after that hourly, as before. The
-- rest of private.request_social_run is as in 20261230140000.
do $migration$
declare
  v_def text := pg_get_functiondef('private.request_social_run()'::regprocedure);
  v_old text := 'elsif extract(minute from now()) < 5
    and exists (';
  v_new text := 'elsif exists (select 1 from public.social_posts p, jsonb_each(p.results) r
      where p.status = ''sent'' and p.post_at between now() - interval ''1 hour'' and now() - interval ''4 minutes''
        and r.value ->> ''state'' = ''scheduled''
        and coalesce((r.value ->> ''read_at'')::timestamptz, ''epoch'') < greatest(p.post_at, now() - interval ''9 minutes'')) then
    v_task := ''read'';
  elsif extract(minute from now()) < 5
    and exists (';
begin
  if position('interval ''4 minutes''' in v_def) = 0 then
    if position(v_old in v_def) = 0 then
      raise exception 'request_social_run is not the version this changes';
    end if;
    execute replace(v_def, v_old, v_new);
  end if;
end;
$migration$;
