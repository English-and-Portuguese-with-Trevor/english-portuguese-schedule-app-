-- The post maker's new posts (Trevor, 2026-12-25): every one swipes, has a free
-- page of its own, and three new types join (spot the mistake, guess the
-- meaning, this or that). KINDS in src/lib/social.ts.
alter table public.social_posts drop constraint if exists social_posts_kind_check;
alter table public.social_posts add constraint social_posts_kind_check
  check (kind in ('mistake', 'meaning', 'choice', 'words', 'quiz', 'fill', 'verb', 'expression', 'culture', 'question', 'review'));
alter table public.social_refs drop constraint if exists social_refs_kind_check;
alter table public.social_refs add constraint social_refs_kind_check
  check (kind in ('mistake', 'meaning', 'choice', 'words', 'quiz', 'fill', 'verb', 'expression', 'culture', 'question', 'review'));

-- Still 16 a week, two on weekdays and three on weekends, now one to answer
-- and one to learn from most days. His own changes to the plan stay.
alter table public.social_settings alter column plan set default '[
  [{"time": "09:00", "kind": "expression"}, {"time": "13:00", "kind": "choice"}, {"time": "17:00", "kind": "review"}],
  [{"time": "09:00", "kind": "verb"}, {"time": "17:00", "kind": "mistake"}],
  [{"time": "09:00", "kind": "words"}, {"time": "17:00", "kind": "choice"}],
  [{"time": "09:00", "kind": "expression"}, {"time": "17:00", "kind": "quiz"}],
  [{"time": "09:00", "kind": "verb"}, {"time": "17:00", "kind": "meaning"}],
  [{"time": "09:00", "kind": "words"}, {"time": "17:00", "kind": "fill"}],
  [{"time": "09:00", "kind": "culture"}, {"time": "13:00", "kind": "mistake"}, {"time": "17:00", "kind": "question"}]
]';
update public.social_settings set plan = default
where plan = '[
  [{"time": "09:00", "kind": "review"}, {"time": "13:00", "kind": "question"}, {"time": "17:00", "kind": "words"}],
  [{"time": "09:00", "kind": "verb"}, {"time": "17:00", "kind": "quiz"}],
  [{"time": "09:00", "kind": "words"}, {"time": "17:00", "kind": "question"}],
  [{"time": "09:00", "kind": "expression"}, {"time": "17:00", "kind": "fill"}],
  [{"time": "09:00", "kind": "words"}, {"time": "17:00", "kind": "quiz"}],
  [{"time": "09:00", "kind": "verb"}, {"time": "17:00", "kind": "expression"}],
  [{"time": "09:00", "kind": "culture"}, {"time": "13:00", "kind": "quiz"}, {"time": "17:00", "kind": "expression"}]
]'::jsonb;

-- What the public page behind his bio (/links/ on the landing site) shows:
-- the posts that went out, never a draft or a scheduled one, and which
-- Portuguese lessons are free right now. Only what a post already made public.
create or replace function public.social_links()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'posts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', left(p.id::text, 8),
        'kind', p.kind,
        'title', p.content -> 'title',
        'lesson', p.content -> 'lesson',
        'slides', p.content -> 'slides',
        'page', p.content -> 'page'
      ) order by p.post_at desc)
      from (
        select id, kind, content, post_at from public.social_posts
        where status in ('sent', 'failed') and post_at <= now() + interval '15 minutes'
          and content ? 'slides' and content ? 'page'
          and exists (select 1 from jsonb_each(results) r where r.value ? 'id' and r.value ->> 'state' <> 'error')
        order by post_at desc limit 60
      ) p
    ), '[]'::jsonb),
    'free', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.value ->> 'id', 'title', l.value ->> 'title', 'article', coalesce((l.value ->> 'article')::boolean, false)) order by l.ordinality)
      from public.site_files f, jsonb_array_elements(f.body) with ordinality l
      where f.name = 'lessons' and l.value ->> 'deck' like 'pt-lesson-%'
        and exists (select 1 from public.site_files t where t.name = 'free-lessons' and t.body ? (l.value ->> 'id'))
    ), '[]'::jsonb)
  );
$$;
revoke execute on function public.social_links() from public;
grant execute on function public.social_links() to anon, authenticated;
