-- =========================================================
-- 0001_enums_and_tables.sql
-- =========================================================
create extension if not exists pgcrypto;

create type public.weight_unit      as enum ('kg','lb');
create type public.accent_color     as enum ('coral','ambar','menta','cielo','lavanda','rosa');
create type public.theme_mode       as enum ('dark','light');
create type public.equipment_level  as enum ('casa','mancuernas_ligas','gym');
create type public.training_focus   as enum ('fuerza','hipertrofia','mantenerme','ligera');
create type public.pain_zone        as enum ('rodillas','espalda_baja','hombros','munecas');
create type public.movement_pattern as enum ('rodilla','cadera','empuje_h','empuje_v','tiron_h','tiron_v',
                                             'hombro_acc','biceps','triceps','gemelos','core');
create type public.muscle_group     as enum ('pecho','espalda','hombros','biceps','triceps','cuadriceps',
                                             'gluteos_femorales','gemelos','core');
create type public.load_type        as enum ('ext','corp','liga','tiempo');
create type public.slot_type        as enum ('principal','secundario','accesorio');
create type public.day_kind         as enum ('fuerza','deporte','descanso');
create type public.sport_impact     as enum ('alto','moderado','bajo');
create type public.sport_category   as enum ('cardio','deporte');
create type public.cardio_type      as enum ('caminata','trote','bici','eliptica','remo','cuerda','hiit');
create type public.cardio_intensity as enum ('suave','moderada','intensa');
create type public.session_effort   as enum ('suave','normal','intensa');
create type public.session_status   as enum ('in_progress','completed','auto_closed');
create type public.energy_level     as enum ('baja','normal','a_tope');
create type public.sleep_range      as enum ('menos_6','h6_7','h7_8','mas_8');
create type public.body_state       as enum ('fresco','cargado','muy_cansado');
create type public.food_preset      as enum ('ligero','en_meta','extra');
create type public.pr_kind          as enum ('peso','e1rm','volumen','reps','tiempo');
create type public.reaction_target  as enum ('session','sport','cardio','pr','goal');
create type public.message_context  as enum ('cualquiera','dia_entreno_pendiente','pareja_ya_entreno',
                                             'ambos_entrenaron','racha_en_riesgo','despues_de_pr','regreso',
                                             'dia_descanso','comodin_usado','meta_cerca');
create type public.goal_metric      as enum ('sesiones','dias_activos','minutos_activos','km_cardio',
                                             'sesiones_juntos','racha_compartida');
create type public.goal_status      as enum ('active','achieved','redeemed','expired','archived');
create type public.proposal_status  as enum ('proposed','accepted','dismissed');
create type public.feed_type        as enum ('session_completed','sport_logged','cardio_logged','pr',
                                             'wildcard_used','goal_created','goal_achieved','achievement');
create type public.push_type        as enum ('partner_done','reaction','nudge','goal_achieved','survey_reminder');

-- ---------- Pareja y perfiles ----------
create table public.couples (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null default 'Nuestro equipo' check (char_length(name) between 1 and 40),
  timezone             text not null default 'America/Mexico_City',
  wildcards_per_month  smallint not null default 2 check (wildcards_per_month between 0 and 4),
  created_at           timestamptz not null default now()
);

create table public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  couple_id              uuid not null references public.couples(id) on delete cascade,
  display_name           text not null check (char_length(display_name) between 1 and 30),
  avatar_emoji           text not null default '🦊',
  accent_color           public.accent_color not null,
  weight_unit            public.weight_unit not null default 'kg',
  theme                  public.theme_mode not null default 'dark',
  water_goal_ml          integer not null default 2000 check (water_goal_ml between 1000 and 4000),
  auto_cardio            boolean not null default false,
  reactions              jsonb not null default
    '[{"emoji":"🔥","label":""},{"emoji":"💪","label":""},{"emoji":"😍","label":""},
      {"emoji":"👏","label":""},{"emoji":"🫶","label":""},{"emoji":"🐐","label":""}]'::jsonb,
  notify_partner_done    boolean not null default true,
  notify_reactions       boolean not null default true,
  notify_nudges          boolean not null default true,
  notify_goals           boolean not null default true,
  notify_survey          boolean not null default true,
  quiet_start            time not null default '22:00',
  quiet_end              time not null default '07:00',
  onboarded_at           timestamptz,
  created_at             timestamptz not null default now(),
  unique (couple_id, accent_color)
);
create index idx_profiles_couple_id on public.profiles (couple_id);

create table public.privacy_settings (
  user_id             uuid primary key references public.profiles(id) on delete cascade,
  share_body          boolean not null default false,
  share_food          boolean not null default false,
  share_health_notes  boolean not null default false,
  share_wellbeing     boolean not null default true,
  updated_at          timestamptz not null default now()
);

-- ---------- Catálogos ----------
create table public.exercises (
  id                 text primary key,
  owner_id           uuid references public.profiles(id) on delete cascade,
  library_number     smallint unique,
  name               text not null check (char_length(name) between 1 and 60),
  pattern            public.movement_pattern not null,
  primary_muscle     public.muscle_group not null,
  secondary_muscles  public.muscle_group[] not null default '{}',
  min_equipment      public.equipment_level not null,
  load_type          public.load_type not null,
  stress             jsonb not null default '{}'::jsonb,
  increment_kg       numeric(5,2),
  increment_lb       numeric(5,2),
  technique_tips     text[] not null default '{}',
  created_at         timestamptz not null default now(),
  check ((owner_id is null) = (library_number is not null))
);
create index idx_exercises_owner_id on public.exercises (owner_id);

create table public.favorites (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  exercise_id  text not null references public.exercises(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, exercise_id)
);
create index idx_favorites_exercise_id on public.favorites (exercise_id);

create table public.sports (
  id          text primary key,
  owner_id    uuid references public.profiles(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 30),
  emoji       text not null default '🏅',
  impact      public.sport_impact not null,
  category    public.sport_category not null default 'deporte',
  met_min     numeric(4,2) not null,
  met_max     numeric(4,2) not null,
  created_at  timestamptz not null default now(),
  check (met_min > 0 and met_max >= met_min)
);
create index idx_sports_owner_id on public.sports (owner_id);

-- ---------- Encuesta y plan ----------
create table public.weekly_surveys (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  week_start       date not null check (extract(isodow from week_start) = 1),
  available_days   smallint[] not null check (cardinality(available_days) between 1 and 7
                                              and available_days <@ array[1,2,3,4,5,6,7]::smallint[]),
  equipment        public.equipment_level not null,
  duration_min     smallint not null check (duration_min in (30,45,60,75)),
  sports           jsonb not null default '[]'::jsonb,
  focus            public.training_focus not null,
  auto_generated   boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, week_start)
);

create table public.survey_pains (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  week_start  date not null,
  zones       public.pain_zone[] not null default '{}',
  primary key (user_id, week_start)
);

create table public.weekly_plans (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles(id) on delete cascade,
  week_start         date not null check (extract(isodow from week_start) = 1),
  survey_id          uuid references public.weekly_surveys(id) on delete set null,
  generator_version  text not null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, week_start)
);
create index idx_weekly_plans_survey_id on public.weekly_plans (survey_id);

create table public.plan_days (
  id                 uuid primary key default gen_random_uuid(),
  plan_id            uuid not null references public.weekly_plans(id) on delete cascade,
  user_id            uuid not null references public.profiles(id) on delete cascade,
  date               date not null,
  kind               public.day_kind not null,
  template           text check (template in ('FB-A','FB-B','FB-C','TORSO-A','TORSO-B','PIERNA-A',
                                              'PIERNA-B','EMPUJE','TIRON')),
  title              text,
  sport_id           text references public.sports(id),
  estimated_minutes  smallint,
  manually_edited    boolean not null default false,
  unique (plan_id, date),
  unique (user_id, date),
  check ((kind = 'fuerza') = (template is not null)),
  check ((kind = 'deporte') = (sport_id is not null))
);
create index idx_plan_days_user_date on public.plan_days (user_id, date);
create index idx_plan_days_sport_id on public.plan_days (sport_id);

create table public.plan_exercises (
  id                   uuid primary key default gen_random_uuid(),
  plan_day_id          uuid not null references public.plan_days(id) on delete cascade,
  user_id              uuid not null references public.profiles(id) on delete cascade,
  position             smallint not null,
  exercise_id          text not null references public.exercises(id),
  slot_pattern         public.movement_pattern,
  slot_type            public.slot_type not null,
  sets                 smallint not null check (sets between 1 and 10),
  reps_min             smallint not null check (reps_min > 0),
  reps_max             smallint not null check (reps_max >= reps_min),
  rest_seconds         smallint not null check (rest_seconds between 15 and 600),
  suggested_weight_kg  numeric(8,3),
  progression_hint     text,
  note                 text,
  unique (plan_day_id, position) deferrable initially deferred
);
create index idx_plan_exercises_plan_day_id on public.plan_exercises (plan_day_id);
create index idx_plan_exercises_exercise_id on public.plan_exercises (exercise_id);
create index idx_plan_exercises_user_id on public.plan_exercises (user_id);

create table public.plan_cardio_blocks (
  id           uuid primary key default gen_random_uuid(),
  plan_day_id  uuid not null references public.plan_days(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  cardio_type  public.cardio_type not null,
  minutes      smallint not null check (minutes between 5 and 180),
  intensity    public.cardio_intensity not null,
  distance_km  numeric(6,2) check (distance_km > 0),
  auto_added   boolean not null default false
);
create index idx_plan_cardio_blocks_plan_day_id on public.plan_cardio_blocks (plan_day_id);
create index idx_plan_cardio_blocks_user_id on public.plan_cardio_blocks (user_id);

create table public.shared_day_proposals (
  id             uuid primary key default gen_random_uuid(),
  couple_id      uuid not null references public.couples(id) on delete cascade,
  week_start     date not null,
  date           date not null,
  proposed_by    uuid not null references public.profiles(id) on delete cascade,
  status         public.proposal_status not null default 'proposed',
  responded_by   uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (couple_id, date)
);
create index idx_shared_day_proposed_by on public.shared_day_proposals (proposed_by);
create index idx_shared_day_responded_by on public.shared_day_proposals (responded_by);

-- ---------- Entrenos y actividades ----------
create table public.workout_sessions (
  id              uuid primary key,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  plan_day_id     uuid references public.plan_days(id) on delete set null,
  date            date not null,
  title           text not null,
  template        text,
  is_light        boolean not null default false,
  status          public.session_status not null default 'in_progress',
  started_at      timestamptz not null,
  ended_at        timestamptz,
  active_minutes  smallint,
  effort          public.session_effort,
  met             numeric(4,2),
  kcal            numeric(7,1),
  volume_kg       numeric(10,2),
  note            text check (char_length(note) <= 500),
  photo_path      text,
  created_at      timestamptz not null default now()
);
create index idx_workout_sessions_user_date on public.workout_sessions (user_id, date);
create index idx_workout_sessions_plan_day_id on public.workout_sessions (plan_day_id);
create unique index one_open_session_per_day on public.workout_sessions (user_id, date)
  where status = 'in_progress';

create table public.session_exercises (
  id            uuid primary key,
  session_id    uuid not null references public.workout_sessions(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  exercise_id   text not null references public.exercises(id),
  position      smallint not null,
  planned_sets  smallint not null default 3,
  reps_min      smallint not null,
  reps_max      smallint not null,
  rest_seconds  smallint not null,
  created_at    timestamptz not null default now()
);
create index idx_session_exercises_user_ex_created on public.session_exercises (user_id, exercise_id, created_at desc);
create index idx_session_exercises_session_id on public.session_exercises (session_id);
create index idx_session_exercises_exercise_id on public.session_exercises (exercise_id);

create table public.sets (
  id                   uuid primary key,
  session_exercise_id  uuid not null references public.session_exercises(id) on delete cascade,
  session_id           uuid not null references public.workout_sessions(id) on delete cascade,
  user_id              uuid not null references public.profiles(id) on delete cascade,
  set_index            smallint not null check (set_index >= 1),
  weight_kg            numeric(8,3) check (weight_kg >= 0),
  input_value          numeric(8,3),
  input_unit           public.weight_unit,
  reps                 smallint check (reps between 0 and 200),
  seconds              smallint check (seconds between 0 and 3600),
  is_warmup            boolean not null default false,
  completed_at         timestamptz not null default now(),
  unique (session_exercise_id, set_index)
);
create index idx_sets_session_id on public.sets (session_id);
create index idx_sets_user_id on public.sets (user_id);

create table public.cardio_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  session_id   uuid references public.workout_sessions(id) on delete cascade,
  date         date not null,
  cardio_type  public.cardio_type not null,
  minutes      smallint not null check (minutes between 1 and 300),
  intensity    public.cardio_intensity not null,
  distance_km  numeric(6,2) check (distance_km > 0),
  met          numeric(4,2) not null,
  kcal         numeric(7,1),
  note         text check (char_length(note) <= 500),
  photo_path   text,
  created_at   timestamptz not null default now()
);
create index idx_cardio_logs_user_date on public.cardio_logs (user_id, date);
create index idx_cardio_logs_session_id on public.cardio_logs (session_id);

create table public.sport_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  sport_id    text not null references public.sports(id),
  date        date not null,
  minutes     smallint not null check (minutes between 5 and 300),
  effort      smallint not null check (effort between 1 and 10),
  met         numeric(4,2) not null,
  kcal        numeric(7,1),
  note        text check (char_length(note) <= 500),
  photo_path  text,
  created_at  timestamptz not null default now()
);
create index idx_sport_logs_user_date on public.sport_logs (user_id, date);
create index idx_sport_logs_sport_id on public.sport_logs (sport_id);

create table public.personal_records (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  exercise_id  text not null references public.exercises(id),
  session_id   uuid not null references public.workout_sessions(id) on delete cascade,
  set_id       uuid references public.sets(id) on delete set null,
  kind         public.pr_kind not null,
  value        numeric(10,3) not null,
  achieved_at  timestamptz not null,
  unique (session_id, exercise_id, kind)
);
create index idx_personal_records_user_ex_kind on public.personal_records (user_id, exercise_id, kind);
create index idx_personal_records_exercise_id on public.personal_records (exercise_id);
create index idx_personal_records_set_id on public.personal_records (set_id);

-- ---------- Check-in, cuerpo y comida ----------
create table public.checkin_wellbeing (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  energy      public.energy_level,
  sleep       public.sleep_range,
  body        public.body_state,
  water_ml    integer not null default 0 check (water_ml between 0 and 10000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.checkin_food (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  preset      public.food_preset not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.nutrition_settings (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  kcal_goal  integer check (kcal_goal between 1200 and 4000)
);

create table public.health_notes (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  note        text not null check (char_length(note) between 1 and 500),
  updated_at  timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.body_weights (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  date         date not null,
  weight_kg    numeric(6,3) not null check (weight_kg between 25 and 300),
  input_value  numeric(6,3) not null,
  input_unit   public.weight_unit not null,
  created_at   timestamptz not null default now(),
  unique (user_id, date)
);

create table public.body_measurements (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  date       date not null,
  waist_cm   numeric(5,1),
  hip_cm     numeric(5,1),
  arm_cm     numeric(5,1),
  thigh_cm   numeric(5,1),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

-- ---------- Rachas, pareja y motivación ----------
create table public.wildcards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  date        date not null,
  created_at  timestamptz not null default now(),
  unique (user_id, date)
);

create table public.reactions (
  id           uuid primary key default gen_random_uuid(),
  couple_id    uuid not null references public.couples(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  target_type  public.reaction_target not null,
  target_id    uuid not null,
  target_owner uuid not null references public.profiles(id) on delete cascade,
  emoji        text not null check (char_length(emoji) between 1 and 16),
  created_at   timestamptz not null default now(),
  unique (user_id, target_type, target_id, emoji)
);
create index idx_reactions_target on public.reactions (target_type, target_id);
create index idx_reactions_couple_id on public.reactions (couple_id);
create index idx_reactions_target_owner on public.reactions (target_owner);

create table public.motivation_messages (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  context     public.message_context not null default 'cualquiera',
  body        text not null check (char_length(body) between 1 and 140),
  created_at  timestamptz not null default now()
);
create index idx_motivation_messages_couple_id on public.motivation_messages (couple_id);
create index idx_motivation_messages_author_id on public.motivation_messages (author_id);

create table public.message_views (
  recipient_id  uuid not null references public.profiles(id) on delete cascade,
  message_id    uuid not null references public.motivation_messages(id) on delete cascade,
  shown_on      date not null,
  primary key (recipient_id, message_id, shown_on)
);
create index idx_message_views_message_id on public.message_views (message_id);

create table public.nudges (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  from_id     uuid not null references public.profiles(id) on delete cascade,
  to_id       uuid not null references public.profiles(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now(),
  check (from_id <> to_id)
);
create index idx_nudges_from_created on public.nudges (from_id, created_at desc);
create index idx_nudges_couple_id on public.nudges (couple_id);
create index idx_nudges_to_id on public.nudges (to_id);

create table public.team_goals (
  id            uuid primary key default gen_random_uuid(),
  couple_id     uuid not null references public.couples(id) on delete cascade,
  created_by    uuid not null references public.profiles(id) on delete cascade,
  metric        public.goal_metric not null,
  target        numeric(10,2) not null check (target > 0),
  period_start  date not null,
  period_end    date not null check (period_end >= period_start),
  reward        text not null check (char_length(reward) between 1 and 60),
  status        public.goal_status not null default 'active',
  achieved_at   timestamptz,
  redeemed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index idx_team_goals_couple_status on public.team_goals (couple_id, status);
create index idx_team_goals_created_by on public.team_goals (created_by);

create table public.feed_events (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  actor_id    uuid not null references public.profiles(id) on delete cascade,
  type        public.feed_type not null,
  ref_id      uuid,
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index idx_feed_events_couple_created on public.feed_events (couple_id, created_at desc);
create index idx_feed_events_actor_id on public.feed_events (actor_id);

create table public.achievements (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  code         text not null,
  achieved_at  timestamptz not null default now(),
  primary key (user_id, code)
);

-- ---------- Push ----------
create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index idx_push_subscriptions_user_id on public.push_subscriptions (user_id);

create table public.push_log (
  id         bigint generated always as identity primary key,
  to_user    uuid not null references public.profiles(id) on delete cascade,
  type       public.push_type not null,
  ref_id     uuid,
  sent_at    timestamptz not null default now(),
  delivered  boolean not null default true
);
create index idx_push_log_lookup on public.push_log (to_user, type, ref_id, sent_at desc);
