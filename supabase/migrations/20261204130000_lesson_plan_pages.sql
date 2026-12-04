-- Lesson pages (Trevor, 2026-12-04): a lesson plan can carry a full lesson page,
-- built like the Thanksgiving mini-lesson ("Oração da refeição" page): vocab
-- with pronunciation, grammar notes, typeable fill-in-the-blank, speaking and
-- writing, with the minutes of each part. The page is JSON (the landing repo's
-- src/admin/lessonPage.js says its shape) that the admin dashboard draws at
-- /admin/#/lesson/<id>. Admins only, like the rest of lesson_plans.
alter table public.lesson_plans add column if not exists page jsonb;
alter table public.lesson_plans drop constraint if exists lesson_plans_page_shape;
alter table public.lesson_plans add constraint lesson_plans_page_shape
  check (page is null or (jsonb_typeof(page) = 'object' and jsonb_typeof(page -> 'sections') = 'array' and octet_length(page::text) <= 200000));
