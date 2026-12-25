-- The post maker (Trevor, 2026-12-25): social media posts made from the
-- lessons site's Portuguese decks, drafted ahead with a day and time each,
-- and sent only once Trevor approves that very post (landing repo, /posts/;
-- src/lib/social*.ts here). Admins only: no student reads or writes any of it.

create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  -- The post types: KINDS in src/lib/social.ts.
  kind text not null check (kind in ('words', 'quiz', 'fill', 'verb', 'expression', 'culture', 'question', 'review')),
  -- draft: waiting for Trevor. approved: goes out at post_at. sending: being
  -- handed over. sent: handed to every network (each one's outcome in
  -- results). failed: at least one network didn't take it. skipped: not used.
  status text not null default 'draft' check (status in ('draft', 'approved', 'sending', 'sent', 'failed', 'skipped')),
  post_at timestamptz not null,
  -- Pictures only for now, so no YouTube: it takes nothing but video.
  networks text[] not null check (networks <@ array['instagram', 'tiktok', 'facebook'] and cardinality(networks) > 0),
  -- The lesson, the cover line and the words, copied from the deck (Content in src/lib/social.ts).
  content jsonb not null,
  caption text not null check (length(caption) between 1 and 1500),
  tags text[] not null default '{}',
  -- Its files in the public bucket 'social', drawn when he approves.
  pictures text[] not null default '{}',
  -- { instagram: { id, state: 'scheduled' | 'sent' | 'error', link, error, metrics, read_at }, ... }
  results jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  claimed_at timestamptz
);
create index if not exists social_posts_status_at on public.social_posts (status, post_at);

alter table public.social_posts enable row level security;
revoke all on public.social_posts from public, anon, authenticated;
grant select, insert, update, delete on public.social_posts to authenticated;
grant all on public.social_posts to service_role;

drop policy if exists social_posts_admin on public.social_posts;
create policy social_posts_admin on public.social_posts
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- An approval covers the post as Trevor saw it: change what it says or where
-- it goes and it's a draft again. Moving its time keeps the approval.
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
  if new.status = 'approved' and old.status is distinct from 'approved' then
    if cardinality(new.pictures) = 0 then
      raise exception 'A post needs its pictures before it can be approved.';
    end if;
    new.approved_at := now();
    -- Trying again: a network that already has the post keeps it, and isn't sent it twice.
    new.results := coalesce((select jsonb_object_agg(r.key, r.value) from jsonb_each(old.results) r where r.value ? 'id' and r.value ->> 'state' <> 'error'), '{}'::jsonb);
  end if;
  if new.status in ('draft', 'skipped') then
    new.approved_at := null;
    new.claimed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists social_post_changed on public.social_posts;
create trigger social_post_changed before update on public.social_posts
  for each row execute function private.social_post_changed();

-- The week's plan and where posts go: one row.
create table if not exists public.social_settings (
  id boolean primary key default true check (id),
  -- One list a weekday, Sunday first, of { "time": "09:00", "kind": "words" },
  -- Denver's clock. Two a day and three on weekends to start with (Trevor's
  -- ask); he changes it on the page.
  plan jsonb not null default '[
    [{"time": "09:00", "kind": "review"}, {"time": "13:00", "kind": "question"}, {"time": "17:00", "kind": "words"}],
    [{"time": "09:00", "kind": "verb"}, {"time": "17:00", "kind": "quiz"}],
    [{"time": "09:00", "kind": "words"}, {"time": "17:00", "kind": "question"}],
    [{"time": "09:00", "kind": "expression"}, {"time": "17:00", "kind": "fill"}],
    [{"time": "09:00", "kind": "words"}, {"time": "17:00", "kind": "quiz"}],
    [{"time": "09:00", "kind": "verb"}, {"time": "17:00", "kind": "expression"}],
    [{"time": "09:00", "kind": "culture"}, {"time": "13:00", "kind": "quiz"}, {"time": "17:00", "kind": "expression"}]
  ]' check (jsonb_typeof(plan) = 'array' and jsonb_array_length(plan) = 7),
  networks text[] not null default '{instagram,tiktok,facebook}' check (networks <@ array['instagram', 'tiktok', 'facebook'] and cardinality(networks) > 0),
  -- The next week's drafts by themselves when fewer than six posts are left.
  auto_draft boolean not null default true
);
insert into public.social_settings (id) values (true) on conflict do nothing;

alter table public.social_settings enable row level security;
revoke all on public.social_settings from public, anon, authenticated;
grant select, update on public.social_settings to authenticated;
grant all on public.social_settings to service_role;
drop policy if exists social_settings_admin on public.social_settings;
create policy social_settings_admin on public.social_settings
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- Posts by other creators that Trevor wants to compare with (his ask,
-- 2026-12-25): the link and the numbers he read off the post, typed by hand.
-- Never their pictures or their text.
create table if not exists public.social_refs (
  id uuid primary key default gen_random_uuid(),
  url text not null check (url ~ '^https://' and length(url) <= 500),
  network text not null check (network in ('instagram', 'tiktok', 'facebook', 'youtube')),
  creator text not null check (length(creator) between 1 and 80),
  -- The nearest of our own post types, to compare like with like.
  kind text not null check (kind in ('words', 'quiz', 'fill', 'verb', 'expression', 'culture', 'question', 'review')),
  views int check (views >= 0),
  likes int check (likes >= 0),
  comments int check (comments >= 0),
  -- What he thinks makes it work.
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now()
);
alter table public.social_refs enable row level security;
revoke all on public.social_refs from public, anon, authenticated;
grant select, insert, update, delete on public.social_refs to authenticated;
grant all on public.social_refs to service_role;
drop policy if exists social_refs_admin on public.social_refs;
create policy social_refs_admin on public.social_refs
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- How many requests a day went to Buffer, whose free plan allows 3,000 in 30 days.
create table if not exists public.social_calls (
  day date primary key default (now() at time zone 'UTC')::date,
  calls int not null default 0
);
alter table public.social_calls enable row level security;
revoke all on public.social_calls from public, anon, authenticated;
grant all on public.social_calls to service_role;

create or replace function public.count_social_calls(p_calls int)
returns void
language sql
set search_path = ''
as $$
  insert into public.social_calls as c (calls) values (p_calls)
  on conflict (day) do update set calls = c.calls + excluded.calls;
$$;
revoke execute on function public.count_social_calls(int) from public, anon, authenticated;
grant execute on function public.count_social_calls(int) to service_role;

-- What the posts use, for the admin board's tracker: bytes, AI cost, Buffer
-- requests. Admins only; the limits they're held against are in the landing
-- repo's src/posts/posts.js.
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
    'buffer_calls', (select coalesce(sum(calls), 0) from public.social_calls where day > (now() at time zone 'UTC')::date - 30)
  );
end;
$$;
revoke execute on function public.social_resources() from public, anon;
grant execute on function public.social_resources() to authenticated;

-- The pictures. Public to read, since the networks fetch them by address;
-- only admins (and the server) add or remove files. They hold only what gets
-- posted anyway.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social', 'social', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists social_files_admin on storage.objects;
create policy social_files_admin on storage.objects
  for all to authenticated
  using (bucket_id = 'social' and private.is_admin())
  with check (bucket_id = 'social' and private.is_admin());

-- Takes the approved posts due in the next 15 minutes, each one once: marked
-- 'sending' before anything is sent, so a job that dies halfway never posts
-- twice. A post more than a day late isn't sent: it's marked failed instead.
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
  where status = 'approved' and post_at < now() - interval '1 day';
  -- Sending for 15 minutes with no answer: say so, never send again by itself.
  update public.social_posts
  set status = 'failed',
      results = (select jsonb_object_agg(n, coalesce(results -> n, jsonb_build_object('state', 'error', 'error', 'It stopped halfway. Check the account before you send it again.'))) from unnest(networks) n)
  where status = 'sending' and claimed_at < now() - interval '15 minutes';
  return query
    update public.social_posts
    set status = 'sending', claimed_at = now()
    where status = 'approved' and approved_at is not null and post_at <= now() + interval '15 minutes'
    returning *;
end;
$$;
revoke execute on function public.claim_social_posts(text) from public, anon, authenticated;
grant execute on function public.claim_social_posts(text) to service_role;

-- pg_cron: every 5 minutes, asks the schedule app to send what's due and to
-- read back how the sent ones are doing; most runs find nothing and stop here.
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
    and (select count(*) from public.social_posts where status in ('draft', 'approved')) < 6 then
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

select cron.schedule('social-posts', '*/5 * * * *', 'select private.request_social_run()');

-- The drafts' words are one more AI feature paid from the tools pool:
-- 'social' (admin only). Keep the lists in step with POOL_FEATURES in src/lib/ai.ts.
alter table public.ai_turns drop constraint if exists ai_turns_feature_check;
alter table public.ai_turns add constraint ai_turns_feature_check
  check (feature in ('partner', 'helper', 'questions', 'vocab', 'writing', 'story', 'madlibs', 'why', 'classnote', 'classplan', 'homework', 'lessonpage', 'chatnote', 'saythis', 'social'));

create or replace function public.ai_limits(p_user uuid, p_conversation uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with period as (
    select case when extract(day from now() at time zone 'UTC') >= 27
      then date_trunc('month', now() at time zone 'UTC') + interval '26 days'
      else date_trunc('month', now() at time zone 'UTC') - interval '1 month' + interval '26 days'
    end at time zone 'UTC' as start
  )
  select jsonb_build_object(
    'month_cost', coalesce((select sum(cost) from public.ai_turns, period where created_at >= period.start
      and feature not in ('writing', 'story', 'madlibs', 'why', 'classnote', 'classplan', 'homework', 'lessonpage', 'chatnote', 'saythis', 'social')), 0),
    'pool_cost', coalesce((select sum(cost) from public.ai_turns where feature in ('writing', 'story', 'madlibs', 'why', 'classnote', 'classplan', 'homework', 'lessonpage', 'chatnote', 'saythis', 'social')), 0),
    'period_cost', coalesce((select sum(cost) from public.ai_turns, period where created_at >= period.start), 0),
    'day_turns', (select count(*) from public.ai_turns where user_id = p_user and created_at > now() - interval '24 hours'),
    'minute_turns', (select count(*) from public.ai_turns where user_id = p_user and created_at > now() - interval '1 minute'),
    'conversation_turns', (select count(*) from public.ai_turns where user_id = p_user and conversation_id = p_conversation),
    'off_topic_turns', (select count(*) from public.ai_turns where user_id = p_user and conversation_id = p_conversation and off_topic)
  );
$$;

create or replace function public.ai_pool_cost()
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(cost), 0) from public.ai_turns where feature in ('writing', 'story', 'madlibs', 'why', 'classnote', 'classplan', 'homework', 'lessonpage', 'chatnote', 'saythis', 'social');
$$;
