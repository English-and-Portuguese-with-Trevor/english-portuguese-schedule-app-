-- One more admin-only AI feature on /api/ai, paid from the tools pool:
-- 'chatnote' (Trevor, 2026-12-21: "make a button that summarizes notes and
-- suggests vocabulary if in the target language of the student"): the lessons
-- site's class chat (its src/components/ClassChat.jsx) turned into a short
-- class summary and the new words in the language the student is learning,
-- which Trevor edits before saving to that day's class note. The chat itself
-- is never kept in ai_turns (it's deleted 12 hours after it's sent): the
-- ledger row says only how many lines it had. Keep the lists in step with
-- POOL_FEATURES in src/lib/ai.ts.
alter table public.ai_turns drop constraint if exists ai_turns_feature_check;
alter table public.ai_turns add constraint ai_turns_feature_check
  check (feature in ('partner', 'helper', 'questions', 'vocab', 'writing', 'story', 'madlibs', 'why', 'classnote', 'classplan', 'homework', 'lessonpage', 'chatnote'));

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
      and feature not in ('writing', 'story', 'madlibs', 'why', 'classnote', 'classplan', 'homework', 'lessonpage', 'chatnote')), 0),
    'pool_cost', coalesce((select sum(cost) from public.ai_turns where feature in ('writing', 'story', 'madlibs', 'why', 'classnote', 'classplan', 'homework', 'lessonpage', 'chatnote')), 0),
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
  select coalesce(sum(cost), 0) from public.ai_turns where feature in ('writing', 'story', 'madlibs', 'why', 'classnote', 'classplan', 'homework', 'lessonpage', 'chatnote');
$$;
