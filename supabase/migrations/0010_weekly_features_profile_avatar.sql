-- Exercise #70: Aducción de cadera en máquina
insert into public.exercises (
  id, owner_id, library_number, name, pattern, primary_muscle, secondary_muscles,
  min_equipment, load_type, stress, increment_kg, increment_lb, technique_tips
) values (
  'aduccion-maquina', null, 70, 'Aducción de cadera en máquina', 'cadera',
  'gluteos_femorales', array['cuadriceps']::public.muscle_group[],
  'gym', 'ext', '{"rodillas":"M"}'::jsonb, 2.5, 5,
  array['Cierra los muslos controlando el movimiento','Pausa breve al juntar y regresa lento sin golpear las placas']
)
on conflict (id) do update set
  library_number = excluded.library_number,
  name = excluded.name,
  pattern = excluded.pattern,
  primary_muscle = excluded.primary_muscle,
  secondary_muscles = excluded.secondary_muscles,
  min_equipment = excluded.min_equipment,
  load_type = excluded.load_type,
  stress = excluded.stress,
  increment_kg = excluded.increment_kg,
  increment_lb = excluded.increment_lb,
  technique_tips = excluded.technique_tips;

-- Profile photo column + column-level UPDATE grant
alter table public.profiles add column if not exists avatar_path text;
grant update (avatar_path) on public.profiles to authenticated;

-- Single reaction per user per target (deduplicate keeping newest)
delete from public.reactions a
using (
  select id,
         row_number() over (
           partition by user_id, target_type, target_id
           order by created_at desc, id desc
         ) as rn
  from public.reactions
) b
where a.id = b.id and b.rn > 1;

alter table public.reactions
  drop constraint if exists reactions_user_id_target_type_target_id_emoji_key;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reactions_user_target_unique'
      and conrelid = 'public.reactions'::regclass
  ) then
    alter table public.reactions
      add constraint reactions_user_target_unique unique (user_id, target_type, target_id);
  end if;
end $$;

-- Daily visits table (non-private, couple-readable for symmetric rest-day streaks)
create table if not exists public.daily_visits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.daily_visits enable row level security;

drop policy if exists "daily_visits_select_couple" on public.daily_visits;
create policy "daily_visits_select_couple" on public.daily_visits
  for select to authenticated
  using ((select private.is_couple_member(user_id)));

drop policy if exists "daily_visits_insert_own" on public.daily_visits;
create policy "daily_visits_insert_own" on public.daily_visits
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "daily_visits_delete_own" on public.daily_visits;
create policy "daily_visits_delete_own" on public.daily_visits
  for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, delete on public.daily_visits to authenticated;

-- Backfill existing visits from check-ins & logged activity so recent rest days count immediately.
insert into public.daily_visits (user_id, date)
select distinct user_id, date from (
  select user_id, date from public.checkin_wellbeing
  union
  select user_id, date from public.workout_sessions
  union
  select user_id, date from public.sport_logs
  union
  select user_id, date from public.cardio_logs
  union
  select user_id, date from public.wildcards
) v
on conflict (user_id, date) do nothing;
