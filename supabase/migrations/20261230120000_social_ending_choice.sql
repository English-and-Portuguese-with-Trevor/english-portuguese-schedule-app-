-- The ending he chose for a post (Trevor, 2026-12-26: "give me the option to
-- choose an outro when making a post"). `content.ending` stays the one the post
-- ends on. While this is null, that's the automatic one; once he chooses, this
-- keeps the automatic one ('none' if there was none), so he can go back to it.
-- Outside `content`, so a choice keeps his approval, as a new ending does.
alter table public.social_posts add column if not exists ending_auto text;
