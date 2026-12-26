-- A switch for each network on each post (Trevor, 2026-12-26: "make a switch
-- that would be on all of the media... Everything should be automatically on by
-- default"). `networks` holds the ones that are on. It's no part of what he
-- approved word by word, so flipping one keeps the approval, the time and the
-- order. With every one off, a post keeps its time and goes nowhere: never
-- claimed, never failed. Once a post is handed over it's too late, for its
-- networks and for its ending.
alter table public.social_posts drop constraint if exists social_posts_networks_check;
alter table public.social_posts add constraint social_posts_networks_check
  check (networks <@ array['instagram', 'tiktok', 'facebook']);

-- As before (20261229120000), less the networks, plus the two refusals.
create or replace function private.social_post_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if old.status in ('sending', 'sent') and (new.networks, new.content) is distinct from (old.networks, old.content) then
    raise exception 'Too late: this post is already handed over.';
  end if;
  if old.status = 'approved' and new.status = 'approved' and cardinality(old.networks) = 0 and cardinality(new.networks) > 0 and new.post_at <= now() then
    raise exception 'Its time has passed. Give it a new time first.';
  end if;
  if old.status = 'approved' and new.status = 'approved'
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

-- As before (20261226120000), except that a post that's off everywhere stays put.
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
    where status = 'approved' and approved_at is not null and cardinality(networks) > 0 and post_at <= now() + interval '15 minutes'
    returning *;
end;
$$;

-- As before (20261228120000), except that a post that's off everywhere wakes
-- nothing up, and one whose time passed doesn't count as a post that's left.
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
    where (status = 'approved' and cardinality(networks) > 0 and post_at <= now() + interval '15 minutes')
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
