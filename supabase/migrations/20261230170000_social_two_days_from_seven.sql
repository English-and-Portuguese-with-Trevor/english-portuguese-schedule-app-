-- Two days ahead from 7 PM (Trevor, 2026-12-26: "I'd like to do 2 days out...
-- at the end of this day, it will set up videos for Monday as well. And keep
-- that rule moving forward", then "Midnight is too late. Try 7"). Before 7 PM in
-- Denver, Buffer has the rest of today and all of tomorrow; from 7 PM on, the
-- day after too. The bank fills before that, after the day's last post.
create or replace function private.social_hand_over_until()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select greatest(
    now() + interval '15 minutes',
    case when coalesce((select early_from from public.social_settings where id), '-infinity') <= now()
      then ((now() at time zone 'America/Denver')::date
        + case when (now() at time zone 'America/Denver')::time >= time '19:00' then 3 else 2 end
      )::timestamp at time zone 'America/Denver' - interval '1 second' end
  );
$$;
revoke execute on function private.social_hand_over_until() from public, anon, authenticated;
