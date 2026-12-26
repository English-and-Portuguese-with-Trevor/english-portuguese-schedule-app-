-- The bank fills the next days by itself (Trevor, 2026-12-26: "make it so bank
-- posts will fill automatically after all posts have been completed for the
-- day... And let me have a fill button as well just in case"). The schedule app
-- picks (src/lib/social-fill.ts); here it's checked and saved, all at once.
-- `fill` is what the last one did: { day, at, filled, open }.
alter table public.social_settings add column if not exists fill jsonb;
-- What he scheduled in Buffer himself, like the Friday video: [{ at, title,
-- networks }]. Each takes the nearest of its day's times ("the weekly Friday
-- videos should count as a post"). readResults keeps it.
alter table public.social_settings add column if not exists planned jsonb not null default '[]'::jsonb;
update public.social_settings set planned = '[{"at": "2027-01-02T01:00:00.000Z", "title": "The invitation says eight. What time do you really show up?", "networks": ["instagram"]}]'::jsonb
  where planned = '[]'::jsonb;

-- A time belongs to one post, whoever fills it: the button and this can run at
-- the same moment. Checked at the end of a statement, so a star can still trade
-- times between posts.
alter table public.social_posts drop constraint if exists social_posts_one_a_time;
alter table public.social_posts add constraint social_posts_one_a_time
  exclude using btree (post_at with =) where (status in ('approved', 'sending', 'sent')) deferrable initially immediate;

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
    set fill = jsonb_build_object('day', (now() at time zone 'America/Denver')::date, 'at', now(), 'filled', v_count, 'open', p_open + jsonb_array_length(p_fills) - v_count);
  return v_count;
end;
$$;
revoke execute on function public.fill_social_posts(text, jsonb, int) from public, anon, authenticated;
grant execute on function public.fill_social_posts(text, jsonb, int) to service_role;

-- Buffer gets posts well ahead (Trevor, 2026-12-26: "go ahead and send all of
-- today's posts to buffer. And it should do this daily. There should always be
-- posts for the next day scheduled"): the rest of today and all of tomorrow, in
-- Denver. While Buffer is full (`early_from`), only 15 minutes ahead.
alter table public.social_settings add column if not exists early_from timestamptz;
create or replace function private.social_hand_over_until()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select greatest(
    now() + interval '15 minutes',
    case when coalesce((select early_from from public.social_settings where id), '-infinity') <= now()
      then ((now() at time zone 'America/Denver')::date + 2)::timestamp at time zone 'America/Denver' - interval '1 second' end
  );
$$;
revoke execute on function private.social_hand_over_until() from public, anon, authenticated;

create or replace function public.claim_social_posts(p_secret text)
returns setof public.social_posts
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_cron_secret(p_secret);
  update public.social_posts
  set status = 'failed',
      results = (select jsonb_object_agg(n, coalesce(results -> n, jsonb_build_object('state', 'error', 'error', 'Its time passed before it could be sent.'))) from unnest(networks) n)
  where status = 'approved' and cardinality(networks) > 0 and post_at < now() - interval '1 day';
  -- Sending for 15 minutes with no answer: say so, never send again by itself.
  update public.social_posts
  set status = 'failed',
      results = (select jsonb_object_agg(n, coalesce(results -> n, jsonb_build_object('state', 'error', 'error', 'It stopped halfway. Check the account before you send it again.'))) from unnest(networks) n)
  where status = 'sending' and claimed_at < now() - interval '15 minutes';
  return query
    update public.social_posts
    set status = 'sending', claimed_at = now()
    where status = 'approved' and approved_at is not null and cardinality(networks) > 0 and post_at <= private.social_hand_over_until()
    returning *;
end;
$$;

-- As before (20261230130000), except that a post taken back out of Buffer can
-- change on the way (changePost in the schedule app), with the same rule: new
-- words need his OK again.
create or replace function private.social_post_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if old.status in ('sending', 'sent') and new.status in ('sending', 'sent') and (new.networks, new.content) is distinct from (old.networks, old.content) then
    raise exception 'Too late: this post is already handed over.';
  end if;
  if old.status = 'approved' and new.status = 'approved' and cardinality(old.networks) = 0 and cardinality(new.networks) > 0 and new.post_at <= now() then
    raise exception 'Its time has passed. Give it a new time first.';
  end if;
  if old.status in ('approved', 'sending', 'sent') and new.status = 'approved'
    and (new.kind, new.content - 'ending', new.caption, new.tags) is distinct from (old.kind, old.content - 'ending', old.caption, old.tags) then
    new.status := 'draft';
  end if;
  if old.status = 'banked' and new.status in ('banked', 'approved')
    and (new.kind, new.content - 'ending', new.caption, new.tags) is distinct from (old.kind, old.content - 'ending', old.caption, old.tags) then
    new.status := 'draft';
  end if;
  if new.status in ('banked', 'approved') and old.status is distinct from new.status then
    if cardinality(new.pictures) = 0 then
      raise exception 'A post needs its pictures before it can be approved.';
    end if;
    new.approved_at := now();
    -- Trying again: a network that already has the post keeps it, and isn't sent it twice.
    -- Out of Buffer and back (changePost), it's the new ones that count: none, so it's sent again.
    new.results := coalesce((select jsonb_object_agg(r.key, r.value) from jsonb_each(case when old.status in ('sending', 'sent') then new.results else old.results end) r
      where r.value ? 'id' and r.value ->> 'state' not in ('error', 'removed')), '{}'::jsonb);
  end if;
  if new.status = 'banked' then
    new.post_at := null;
  end if;
  if new.status in ('draft', 'skipped') then
    new.approved_at := null;
    new.claimed_at := null;
  end if;
  return new;
end;
$$;

-- As before (20261230130000), plus: the hand-over above, reading back what waits
-- in Buffer, and the fill, five minutes after the day's last post, or an hour
-- after it when one of the day's failed or is stuck.
create or replace function private.request_social_run()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_task text;
  v_today date := (now() at time zone 'America/Denver')::date;
  -- The day's last post: the plan's last time, or a later one he set himself.
  v_last timestamptz := coalesce(greatest(
    (select max((v_today + (s.slot ->> 'time')::time) at time zone 'America/Denver')
      from public.social_settings st, jsonb_array_elements(st.plan -> extract(dow from v_today)::int) as s(slot)),
    (select max(post_at) from public.social_posts
      where status in ('approved', 'sending', 'sent', 'failed') and cardinality(networks) > 0
        and (post_at at time zone 'America/Denver')::date = v_today),
    (select max((p.one ->> 'at')::timestamptz) from public.social_settings st, jsonb_array_elements(st.planned) as p(one)
      where ((p.one ->> 'at')::timestamptz at time zone 'America/Denver')::date = v_today)
  ), (v_today + time '17:00') at time zone 'America/Denver');
begin
  if exists (select 1 from public.social_posts
    where (status = 'approved' and cardinality(networks) > 0 and post_at <= private.social_hand_over_until())
      or (status = 'sending' and claimed_at < now() - interval '15 minutes')) then
    v_task := 'send';
  elsif extract(minute from now()) < 5
    and exists (select 1 from public.social_posts p, jsonb_each(p.results) r
      where p.status in ('sent', 'failed') and p.post_at > now() - interval '30 days'
        and r.value ? 'id'
        -- Out: hourly until it's up, then once a day. Waiting in Buffer: four times a day.
        and case when p.post_at < now() then r.value ->> 'state' = 'scheduled' or coalesce((r.value ->> 'read_at')::timestamptz, 'epoch') < now() - interval '1 day'
          else r.value ->> 'state' = 'scheduled' and coalesce((r.value ->> 'read_at')::timestamptz, p.claimed_at) < now() - interval '6 hours' end) then
    v_task := 'read';
  elsif v_last <= now() - interval '5 minutes'
    and (select coalesce(fill ->> 'day', '') < v_today::text from public.social_settings)
    and exists (select 1 from public.social_posts where status = 'banked' and cardinality(networks) > 0 and cardinality(pictures) > 0)
    -- One that failed or is stuck holds it up for an hour, no longer.
    and (v_last <= now() - interval '1 hour' or not exists (select 1 from public.social_posts
      where status in ('approved', 'sending', 'failed') and cardinality(networks) > 0 and post_at <= now()
        and (post_at at time zone 'America/Denver')::date = v_today)) then
    v_task := 'fill';
  elsif extract(hour from now()) = 14 and extract(minute from now()) between 10 and 14
    and (select auto_draft from public.social_settings)
    and (select count(*) from public.social_posts where status in ('draft', 'banked') or (status = 'approved' and post_at > now())) < 6 then
    v_task := 'draft';
  else
    return;
  end if;
  select value into v_secret from private.app_settings where key = 'cron_secret';
  if v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := 'https://schedule.englishandportuguesewithtrevor.com/api/social/run',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    body := jsonb_build_object('task', v_task),
    timeout_milliseconds := 10000
  );
end;
$$;
