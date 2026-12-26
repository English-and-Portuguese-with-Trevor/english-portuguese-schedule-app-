-- The star on a post (Trevor, 2026-12-26: "If I star them, they should go out
-- before the rest"): when he gave it, since the ones starred first go first.
-- Which posts move is worked out on his page (starMoves in the landing repo's
-- src/posts/posts.js); star_social_post below does all of it or nothing.
alter table public.social_posts add column if not exists starred_at timestamptz;

-- As before (20261228120000), except that the ending is no part of what he
-- approved word by word: the endings take turns by time, so they change hands
-- when posts trade places, and nothing drawn or written in the post changes.
create or replace function private.social_post_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if old.status = 'approved' and new.status = 'approved'
    and (new.kind, new.content - 'ending', new.caption, new.tags, new.networks) is distinct from (old.kind, old.content - 'ending', old.caption, old.tags, old.networks) then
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

-- The star and every post it moves: p_moves is [{ id, was, at, ending }], `was`
-- the time the page saw and `at` the new one, null for the bank. Refused whole
-- when a post isn't where the page saw it, isn't approved, or is on its way to
-- Buffer (claim_social_posts takes a post 15 minutes before its time), so a
-- page left open can't undo what happened since. As the caller, so the admins'
-- policy on social_posts holds here too.
create or replace function public.star_social_post(p_id uuid, p_starred boolean, p_moves jsonb default '[]'::jsonb)
returns setof public.social_posts
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_soon timestamptz := now() + interval '15 minutes';
begin
  if private.is_admin() is not true then
    raise exception 'Admins only.';
  end if;
  perform 1 from public.social_posts p
    where p.id = p_id or p.id in (select m.id from jsonb_to_recordset(p_moves) as m(id uuid))
    order by p.id for update;
  if exists (
    select 1 from jsonb_to_recordset(p_moves) as m(id uuid, was timestamptz, "at" timestamptz)
    left join public.social_posts p on p.id = m.id
    where p.id is null or p.status not in ('approved', 'banked')
      or p.post_at is distinct from m.was or m.was <= v_soon or m."at" <= v_soon
  ) then
    raise exception 'The schedule changed while this page was open. Try the star again.';
  end if;
  update public.social_posts p
    set starred_at = case when p_starred then coalesce(p.starred_at, now()) end
    where p.id = p_id;
  update public.social_posts p
    set status = case when m."at" is null then 'banked' else 'approved' end,
        post_at = m."at",
        content = case when m.ending is null then p.content else jsonb_set(p.content, '{ending}', to_jsonb(m.ending)) end
    from jsonb_to_recordset(p_moves) as m(id uuid, "at" timestamptz, ending text)
    where p.id = m.id;
  return query
    select p.* from public.social_posts p
    where p.id = p_id or p.id in (select m.id from jsonb_to_recordset(p_moves) as m(id uuid));
end;
$$;
revoke execute on function public.star_social_post(uuid, boolean, jsonb) from public, anon;
grant execute on function public.star_social_post(uuid, boolean, jsonb) to authenticated;
