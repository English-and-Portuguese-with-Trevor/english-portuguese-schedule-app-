-- The holidays' posts (Trevor, 2027-01-01: "relevant posts that are going to go
-- out the day before and the day of for all major holidays, Brazil and United
-- States... so that I can choose between maybe 3 or 4 holiday posts"). The
-- calendar and the writing are in src/lib/holidays.ts and social-jobs.ts.
--
-- `holiday` is the one a post was made for, with its year ("carnaval-2027"),
-- and `for_day` the day it's meant for: the day before, or the day. Its status
-- is 'holiday' while it waits for him to choose: apart from the drafts and the
-- bank, so nothing that fills, counts or approves those ever takes it, and one
-- he doesn't pick never goes out.
alter table public.social_posts add column if not exists holiday text;
alter table public.social_posts add column if not exists for_day date;
alter table public.social_posts drop constraint if exists social_posts_status_check;
alter table public.social_posts add constraint social_posts_status_check
  check (status in ('draft', 'banked', 'approved', 'sending', 'sent', 'failed', 'skipped', 'holiday'));
alter table public.social_posts drop constraint if exists social_posts_dated;
alter table public.social_posts add constraint social_posts_dated
  check (post_at is not null or status in ('draft', 'banked', 'skipped', 'holiday'));
alter table public.social_posts drop constraint if exists social_posts_for_holiday;
alter table public.social_posts add constraint social_posts_for_holiday
  check ((holiday is null) = (for_day is null) and (status <> 'holiday' or holiday is not null));

-- The year's calendar for his page, { day, list }, written once a day, and the
-- holidays he wants no posts for.
alter table public.social_settings add column if not exists holidays jsonb;
alter table public.social_settings add column if not exists holidays_skipped text[] not null default '{}';

-- A holiday's post never lands in the week's drafts or the bank, from where it
-- could go out on any day: whatever would put it there puts it back with its
-- holiday's choices. Its own trigger, named to run after social_post_changed.
create or replace function private.social_post_holiday()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.holiday is not null and new.status in ('draft', 'banked', 'holiday') then
    new.status := 'holiday';
    new.post_at := null;
    new.approved_at := null;
    new.claimed_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists social_post_holiday on public.social_posts;
create trigger social_post_holiday before insert or update on public.social_posts
  for each row execute function private.social_post_holiday();

-- Once a day, from 6 AM in Denver, after everything else a run may have to do:
-- the calendar, and the next holidays' posts. The rest of
-- private.request_social_run stays as it is.
do $migration$
declare
  v_def text := pg_get_functiondef('private.request_social_run()'::regprocedure);
  v_old text := 'elsif extract(hour from now()) = 14 and extract(minute from now()) between 10 and 14';
  v_new text := 'elsif (now() at time zone ''America/Denver'')::time >= time ''06:00''
    and (select coalesce(holidays ->> ''day'', '''') < v_today::text from public.social_settings) then
    v_task := ''holidays'';
  ' || v_old;
begin
  if position('''holidays''' in v_def) = 0 then
    if position(v_old in v_def) = 0 then
      raise exception 'request_social_run is not the version this changes';
    end if;
    execute replace(v_def, v_old, v_new);
  end if;
end;
$migration$;
