-- His site keeps the Friday videos and gives Buffer one a week (Trevor,
-- 2027-01-01: "We can go ahead and set up one video per week. Once the Friday
-- video goes out, then we can send next week's. Everything else should only be
-- 2 days ahead"), so they no longer hold Buffer's ten places for weeks.
--
-- A video in `social_settings.videos` goes over by itself once it's `approved`
-- (he said yes to the video and its caption) and has its `video`, `caption` and
-- `at`; `offset` is its cover's moment in milliseconds. The server adds:
-- `file`, its own copy in the bucket below (`from`, `bytes` and `sha256` say of
-- what), `handed` { id, at } once Buffer has it, `tried` and `error`.
-- `hand_now` sends it ahead of its week. What it does: src/lib/social-videos.ts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 52428800, array['video/mp4', 'image/jpeg'])
on conflict (id) do nothing;
drop policy if exists video_files_admin on storage.objects;
create policy video_files_admin on storage.objects
  for all to authenticated
  using (bucket_id = 'videos' and private.is_admin())
  with check (bucket_id = 'videos' and private.is_admin());

-- Something to do for this one: copy its file, or hand it over, from a week
-- before its time. Tried every half hour, and every few minutes around its time. More than a day late it isn't sent, like a post.
create or replace function private.social_video_due(p_video jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    p_video ->> 'approved' = 'true' and p_video ->> 'handed' is null
    and p_video ->> 'video' is not null and p_video ->> 'caption' is not null
    and (p_video ->> 'at')::timestamptz > now() - interval '1 day'
    and (p_video ->> 'file' is null or p_video ->> 'hand_now' = 'true' or (p_video ->> 'at')::timestamptz <= now() + interval '7 days')
    and coalesce((p_video ->> 'tried')::timestamptz, '-infinity') < now() - case when (p_video ->> 'at')::timestamptz between now() - interval '1 hour' and now() + interval '20 minutes' then interval '4 minutes' else interval '29 minutes' end,
    false);
$$;
revoke execute on function private.social_video_due(jsonb) from public, anon, authenticated;

-- The next one to work on, marked as tried in the same step. One that keeps
-- failing lets the others go first.
create or replace function public.claim_social_video(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_videos jsonb;
  v_one jsonb;
begin
  perform private.check_cron_secret(p_secret);
  select videos into v_videos from public.social_settings where id for update;
  select v into v_one from jsonb_array_elements(v_videos) v where private.social_video_due(v)
    order by (v ->> 'tried')::timestamptz nulls first, (v ->> 'at')::timestamptz limit 1;
  if v_one is not null then
    update public.social_settings
      set videos = (select jsonb_agg(case when v ->> 'day' = v_one ->> 'day' then v || jsonb_build_object('tried', now()) else v end order by n) from jsonb_array_elements(videos) with ordinality as e(v, n))
      where id; -- the API refuses an update without one (20261230180000)
  end if;
  return v_one;
end;
$$;
revoke execute on function public.claim_social_video(text) from public, anon, authenticated;
grant execute on function public.claim_social_video(text) to service_role;

-- Changes only these fields of that one; `p_planned` adds it to what waits in
-- Buffer, for the calendar, until the next read of Buffer does.
create or replace function public.save_social_video(p_secret text, p_day text, p_fields jsonb, p_planned jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_cron_secret(p_secret);
  update public.social_settings
    set videos = (select jsonb_agg(case when v ->> 'day' = p_day then v || p_fields else v end order by n) from jsonb_array_elements(videos) with ordinality as e(v, n)),
        planned = case when p_planned is null then planned else planned || jsonb_build_array(p_planned) end
    where jsonb_array_length(videos) > 0;
end;
$$;
revoke execute on function public.save_social_video(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_social_video(text, text, jsonb, jsonb) to service_role;

-- The five-minute look has one more thing to do. The rest stays as it is.
do $migration$
declare
  v_def text := pg_get_functiondef('private.request_social_run()'::regprocedure);
  v_old text := 'elsif v_last <= now() - interval ''5 minutes''';
  v_new text := 'elsif exists (select 1 from public.social_settings st, jsonb_array_elements(st.videos) v where private.social_video_due(v)) then
    v_task := ''videos'';
  ' || v_old;
begin
  if position('''videos''' in v_def) = 0 then
    if position(v_old in v_def) = 0 then
      raise exception 'request_social_run is not the version this changes';
    end if;
    execute replace(v_def, v_old, v_new);
  end if;
end;
$migration$;
