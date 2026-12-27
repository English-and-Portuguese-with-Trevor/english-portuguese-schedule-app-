-- The fill after the day's last post never went through: the API's connections
-- load safeupdate, which refuses an UPDATE without a WHERE, and the line that
-- keeps what the fill did had none. The error undid the whole fill each time,
-- so no post was ever half booked. Same function as in
-- 20261230140000_social_fill.sql, with that one condition added.
create or replace function public.fill_social_posts(p_secret text, p_fills jsonb, p_open int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fill record;
  v_row int;
  v_count int := 0;
begin
  perform private.check_cron_secret(p_secret);
  for v_fill in select f.id, f."at" from jsonb_to_recordset(p_fills) as f(id uuid, "at" timestamptz) order by f."at" loop
    begin
      -- Only one he approved that still waits, and only a time that's still free.
      update public.social_posts p
        set status = 'approved', post_at = v_fill."at"
        where p.id = v_fill.id and p.status = 'banked' and cardinality(p.networks) > 0 and v_fill."at" > now()
          and not exists (select 1 from public.social_posts o where o.post_at = v_fill."at" and o.status in ('approved', 'sending', 'sent', 'failed'));
      get diagnostics v_row = row_count;
      v_count := v_count + v_row;
    exception when exclusion_violation then
      null; -- the button got there first
    end;
  end loop;
  update public.social_settings
    set fill = jsonb_build_object('day', (now() at time zone 'America/Denver')::date, 'at', now(), 'filled', v_count, 'open', p_open + jsonb_array_length(p_fills) - v_count)
    where id;
  return v_count;
end;
$$;
revoke execute on function public.fill_social_posts(text, jsonb, int) from public, anon, authenticated;
grant execute on function public.fill_social_posts(text, jsonb, int) to service_role;
