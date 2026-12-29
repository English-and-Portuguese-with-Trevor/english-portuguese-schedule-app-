-- The AI label (Trevor, 2026-12-29: "all my posts that go out are going to need
-- the AI label unless it's like directly from me"): on for every post, off only
-- when he says one is directly from him. Like a network's switch it's no part
-- of the words he approved, so it keeps the approval and the time, and once a
-- post is handed over it changes only by coming out of Buffer first (changePost).
alter table public.social_posts add column if not exists ai_label boolean not null default true;

do $migration$
declare
  v_def text := pg_get_functiondef('private.social_post_changed()'::regprocedure);
  v_old text := '(new.networks, new.content) is distinct from (old.networks, old.content)';
  v_new text := '(new.networks, new.content, new.ai_label) is distinct from (old.networks, old.content, old.ai_label)';
begin
  if position(v_new in v_def) = 0 then
    if position(v_old in v_def) = 0 then
      raise exception 'social_post_changed is not the version this changes';
    end if;
    execute replace(v_def, v_old, v_new);
  end if;
end;
$migration$;
