-- The Friday videos: [{ day, title, about, rating: { score, good, hold }, slides,
-- video, cover }]. His calendar opens each like a post. One that isn't in Buffer
-- is pending: nothing is scheduled for it (Trevor, 2026-12-26: "wait til the
-- final videos are ready before doing anything"), his page says "Post pending"
-- once he taps the day, and the bank leaves the day's last time open until two
-- days before (pendingTimes). Admins only, like the rest of this table.
alter table public.social_settings add column if not exists videos jsonb not null default '[]'::jsonb;
alter table public.social_settings drop column if exists pending;
