-- The post maker's bank and judge (Trevor, 2026-12-25: "We can bank them for
-- now"). A draft has no date any more: approving puts it in the bank, where it
-- stays, and only Trevor's Schedule gives it a day and time. Nothing in the
-- bank ever reaches Buffer: claim_social_posts takes 'approved' posts alone.
alter table public.social_posts alter column post_at drop not null;
alter table public.social_posts drop constraint if exists social_posts_status_check;
alter table public.social_posts add constraint social_posts_status_check
  check (status in ('draft', 'banked', 'approved', 'sending', 'sent', 'failed', 'skipped'));
alter table public.social_posts drop constraint if exists social_posts_dated;
alter table public.social_posts add constraint social_posts_dated
  check (post_at is not null or status in ('draft', 'banked', 'skipped'));
-- What the judge said ({ score, why, image, sound, words, slide }), for Trevor
-- alone: apart from content, which a post's public page shows.
alter table public.social_posts add column if not exists review jsonb;

-- As before (20261226120000), and a banked post has its pictures, no date, and
-- goes back for his OK when its words change.
create or replace function private.social_post_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if old.status = 'approved' and new.status = 'approved'
    and (new.kind, new.content, new.caption, new.tags, new.networks) is distinct from (old.kind, old.content, old.caption, old.tags, old.networks) then
    new.status := 'draft';
  end if;
  if old.status = 'banked' and new.status in ('banked', 'approved')
    and (new.kind, new.content, new.caption, new.tags) is distinct from (old.kind, old.content, old.caption, old.tags) then
    new.status := 'draft';
  end if;
  if new.status in ('banked', 'approved') and old.status is distinct from new.status then
    if cardinality(new.pictures) = 0 then
      raise exception 'A post needs its pictures before it can be approved.';
    end if;
    new.approved_at := now();
    -- Trying again: a network that already has the post keeps it, and isn't sent it twice.
    new.results := coalesce((select jsonb_object_agg(r.key, r.value) from jsonb_each(old.results) r where r.value ? 'id' and r.value ->> 'state' <> 'error'), '{}'::jsonb);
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

-- Whether his Instagram bio leads to /links/ yet: until he says so, a caption
-- gives the address instead of "link in bio". And what Buffer last said about
-- the account: { accounts: { instagram: "name" }, channels, quota, left, read_at }.
alter table public.social_settings add column if not exists bio_ready boolean not null default false;
alter table public.social_settings add column if not exists buffer jsonb;

-- Requests made for one network alone (its own posts); the rest are for all of them.
alter table public.social_calls add column if not exists networks jsonb not null default '{}'::jsonb;
drop function if exists public.count_social_calls(int);
create or replace function public.count_social_calls(p_calls int, p_networks jsonb default '{}'::jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.social_calls as c (calls, networks) values (p_calls, p_networks)
  on conflict (day) do update set
    calls = c.calls + excluded.calls,
    networks = c.networks || coalesce((
      select jsonb_object_agg(n.key, coalesce((c.networks ->> n.key)::int, 0) + n.value::int)
      from jsonb_each_text(excluded.networks) n
    ), '{}'::jsonb);
$$;
revoke execute on function public.count_social_calls(int, jsonb) from public, anon, authenticated;
grant execute on function public.count_social_calls(int, jsonb) to service_role;

-- As before, and the requests by network and what Buffer allows.
create or replace function public.social_resources()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Admins only.';
  end if;
  return jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'storage_bytes', (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects),
    'picture_bytes', (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects where bucket_id = 'social'),
    'pictures', (select count(*) from storage.objects where bucket_id = 'social'),
    'ai_posts_cost', (select coalesce(sum(cost), 0) from public.ai_turns where feature = 'social'),
    'ai_posts_month', (select coalesce(sum(cost), 0) from public.ai_turns where feature = 'social' and created_at > now() - interval '30 days'),
    'ai_pool_cost', public.ai_pool_cost(),
    'ai_pool_cap', (select tools_cap from public.ai_settings where id),
    'posts_drafted', (select count(*) from public.social_posts),
    'buffer_calls', (select coalesce(sum(calls), 0) from public.social_calls where day > (now() at time zone 'UTC')::date - 30),
    'buffer_networks', (select coalesce(jsonb_object_agg(key, n), '{}'::jsonb) from (
      select e.key, sum(e.value::int) as n from public.social_calls c, jsonb_each_text(c.networks) e
      where c.day > (now() at time zone 'UTC')::date - 30 group by e.key) x),
    'buffer', (select buffer from public.social_settings where id)
  );
end;
$$;

-- As before, except that a full bank stops the writing too.
create or replace function private.request_social_run()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_task text;
begin
  if exists (select 1 from public.social_posts
    where (status = 'approved' and post_at <= now() + interval '15 minutes')
      or (status = 'sending' and claimed_at < now() - interval '15 minutes')) then
    v_task := 'send';
  elsif extract(minute from now()) < 5
    and exists (select 1 from public.social_posts p, jsonb_each(p.results) r
      where p.status in ('sent', 'failed') and p.post_at < now() and p.post_at > now() - interval '30 days'
        and r.value ? 'id'
        and (r.value ->> 'state' = 'scheduled' or coalesce((r.value ->> 'read_at')::timestamptz, 'epoch') < now() - interval '1 day')) then
    v_task := 'read';
  elsif extract(hour from now()) = 14 and extract(minute from now()) between 10 and 14
    and (select auto_draft from public.social_settings)
    and (select count(*) from public.social_posts where status in ('draft', 'banked', 'approved')) < 6 then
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
revoke execute on function private.request_social_run() from public, anon, authenticated;
