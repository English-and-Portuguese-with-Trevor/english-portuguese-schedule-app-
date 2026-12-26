-- The Friday videos still being made: [{ day, title }]. Nothing is scheduled for
-- them (Trevor, 2026-12-26: "wait til the final videos are ready before doing
-- anything"); his page says "Post pending" once he taps the day, and the bank
-- leaves the day's last time open until two days before (pendingTimes).
alter table public.social_settings add column if not exists pending jsonb not null default '[]'::jsonb;
