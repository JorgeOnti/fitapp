-- =========================================================
-- 0007_personalization_live_workout.sql
-- Días por grupo muscular, prioridades, ejercicios que no gustan
-- y temporizador de descanso con aviso push.
-- =========================================================

-- ---------- Plantillas por grupo muscular ----------
-- La lista cerrada de plantillas vive en el dominio (src/domain/generator/days.ts).
alter table public.plan_days drop constraint if exists plan_days_template_check;
alter table public.plan_days add constraint plan_days_template_check
  check (template ~ '^[A-Z][A-Z0-9-]{1,23}$');

-- ---------- Encuesta semanal: división y prioridades ----------
alter table public.weekly_surveys
  add column if not exists split_mode text not null default 'auto'
    check (split_mode in ('auto', 'custom')),
  add column if not exists day_focuses text[] not null default '{}'
    check (cardinality(day_focuses) <= 7),
  add column if not exists priority_muscles text[] not null default '{}'
    check (priority_muscles <@ array['pecho','espalda','hombros','brazos','gluteos','cuadriceps','femorales','core']::text[]);

-- ---------- Ejercicios que no me gustan (solo dueño, como favorites) ----------
create table if not exists public.exercise_dislikes (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  exercise_id  text not null references public.exercises(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, exercise_id)
);
create index if not exists idx_exercise_dislikes_exercise_id on public.exercise_dislikes (exercise_id);

alter table public.exercise_dislikes enable row level security;

create policy exercise_dislikes_select on public.exercise_dislikes for select to authenticated
  using ( user_id = (select auth.uid()) );
create policy exercise_dislikes_insert on public.exercise_dislikes for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy exercise_dislikes_delete on public.exercise_dislikes for delete to authenticated
  using ( user_id = (select auth.uid()) );

revoke all on public.exercise_dislikes from anon, authenticated;
grant select, insert, delete on public.exercise_dislikes to authenticated;

-- ---------- Temporizador de descanso (aviso push con pantalla bloqueada) ----------
-- Una fila por usuario: el token identifica el descanso vigente. Si el usuario ajusta,
-- salta o vuelve a la app, el token cambia o la fila se borra y el aviso pendiente se descarta.
create table if not exists public.rest_timer_alerts (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  token       uuid not null,
  ends_at     timestamptz not null,
  updated_at  timestamptz not null default now()
);

alter table public.rest_timer_alerts enable row level security;

create policy rest_timer_select on public.rest_timer_alerts for select to authenticated
  using ( user_id = (select auth.uid()) );
create policy rest_timer_insert on public.rest_timer_alerts for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy rest_timer_update on public.rest_timer_alerts for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid()) );
create policy rest_timer_delete on public.rest_timer_alerts for delete to authenticated
  using ( user_id = (select auth.uid()) );

revoke all on public.rest_timer_alerts from anon, authenticated;
grant select, insert, update, delete on public.rest_timer_alerts to authenticated;