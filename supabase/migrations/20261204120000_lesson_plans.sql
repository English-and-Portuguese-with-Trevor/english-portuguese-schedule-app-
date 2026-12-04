-- Lesson plans (Trevor, 2026-12-04): a 30-minute plan for one student's class,
-- for Trevor only. He writes them on the student hub of the admin dashboard
-- (landing repo, /admin/#/hub/<id>, Lesson plan), and Claude writes them when
-- he asks it to make a lesson, from what he says the student is working on,
-- else their homework, class notes and the notebook notes they share.
-- Students never read them: admins only, no student policy, nothing shown on
-- the student's dashboard, emailed or pushed.

create table if not exists public.lesson_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  -- The class it's for, when there is one.
  booking_id uuid references public.bookings (id) on delete set null,
  title text not null check (length(title) between 1 and 200),
  plan text not null check (length(plan) between 1 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid()
);
create index if not exists lesson_plans_student_created on public.lesson_plans (student_id, created_at desc);

alter table public.lesson_plans enable row level security;
revoke all on public.lesson_plans from public, anon, authenticated;
grant select, insert, update, delete on public.lesson_plans to authenticated;

drop policy if exists lesson_plans_admin on public.lesson_plans;
create policy lesson_plans_admin on public.lesson_plans
  for all to authenticated using (private.is_admin()) with check (private.is_admin());
