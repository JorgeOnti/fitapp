-- =========================================================
-- 0004_functions.sql
-- =========================================================

-- ---------- Triggers (funciones en esquema private) ----------
create or replace function private.fn_trg_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.fn_trg_profiles_couple_size() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.profiles where couple_id = new.couple_id;
  if v_count >= 2 then
    raise exception 'Una pareja solo puede tener 2 perfiles' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function private.fn_trg_profiles_privacy_default() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.privacy_settings (user_id, share_body, share_food, share_health_notes, share_wellbeing)
  values (new.id, false, false, false, true)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create or replace function private.fn_trg_nudges_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
  v_today date;
  v_count integer;
begin
  select c.timezone into v_tz from public.couples c where c.id = new.couple_id;
  v_tz := coalesce(v_tz, 'America/Mexico_City');
  v_today := (now() at time zone v_tz)::date;

  select count(*) into v_count
  from public.nudges n
  where n.from_id = new.from_id
    and (n.created_at at time zone v_tz)::date = v_today;

  if v_count >= 3 then
    raise exception 'Límite diario de 3 empujones alcanzado' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function private.fn_trg_wildcards_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
  v_limit smallint;
  v_today date;
  v_used integer;
begin
  select c.timezone, c.wildcards_per_month into v_tz, v_limit
  from public.profiles p
  join public.couples c on c.id = p.couple_id
  where p.id = new.user_id;

  v_tz := coalesce(v_tz, 'America/Mexico_City');
  v_limit := coalesce(v_limit, 2);
  v_today := (now() at time zone v_tz)::date;

  if new.date < (v_today - 1) or new.date > v_today then
    raise exception 'El comodín solo puede usarse hoy o ayer' using errcode = 'check_violation';
  end if;

  select count(*) into v_used
  from public.wildcards w
  where w.user_id = new.user_id
    and date_trunc('month', w.date::timestamp) = date_trunc('month', new.date::timestamp);

  if v_used >= v_limit then
    raise exception 'Sin comodines disponibles este mes' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function private.fn_trg_goals_active_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_active integer;
begin
  if new.status = 'active' then
    select count(*) into v_active
    from public.team_goals g
    where g.couple_id = new.couple_id
      and g.status = 'active'
      and g.id <> new.id;
    if v_active >= 3 then
      raise exception 'Máximo 3 metas activas por pareja' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.my_couple_id(),
  private.partner_id(),
  private.is_couple_member(uuid),
  private.can_read_scoped(uuid, text)
to authenticated;

create trigger trg_profiles_couple_size
  before insert on public.profiles
  for each row execute function private.fn_trg_profiles_couple_size();

create trigger trg_profiles_privacy_default
  after insert on public.profiles
  for each row execute function private.fn_trg_profiles_privacy_default();

create trigger trg_nudges_limit
  before insert on public.nudges
  for each row execute function private.fn_trg_nudges_limit();

create trigger trg_wildcards_rules
  before insert on public.wildcards
  for each row execute function private.fn_trg_wildcards_rules();

create trigger trg_goals_active_limit
  before insert or update on public.team_goals
  for each row execute function private.fn_trg_goals_active_limit();

create trigger trg_touch_privacy_settings before update on public.privacy_settings
  for each row execute function private.fn_trg_touch_updated_at();
create trigger trg_touch_weekly_surveys before update on public.weekly_surveys
  for each row execute function private.fn_trg_touch_updated_at();
create trigger trg_touch_weekly_plans before update on public.weekly_plans
  for each row execute function private.fn_trg_touch_updated_at();
create trigger trg_touch_shared_day_proposals before update on public.shared_day_proposals
  for each row execute function private.fn_trg_touch_updated_at();
create trigger trg_touch_checkin_wellbeing before update on public.checkin_wellbeing
  for each row execute function private.fn_trg_touch_updated_at();
create trigger trg_touch_checkin_food before update on public.checkin_food
  for each row execute function private.fn_trg_touch_updated_at();
create trigger trg_touch_health_notes before update on public.health_notes
  for each row execute function private.fn_trg_touch_updated_at();

-- ---------- save_week_plan (SECURITY INVOKER) ----------
create or replace function public.save_week_plan(p jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_week_start date;
  v_from_date date;
  v_survey_id uuid;
  v_gen_ver text;
  v_plan_id uuid;
  v_day jsonb;
  v_day_date date;
  v_day_id uuid;
  v_ex jsonb;
  v_cardio jsonb;
begin
  if v_uid is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  if (p ? 'user_id') and (p->>'user_id')::uuid <> v_uid then
    raise exception 'No puedes guardar un plan para otro usuario' using errcode = '42501';
  end if;

  v_week_start := (p->>'week_start')::date;
  v_from_date := coalesce((p->>'from_date')::date, v_week_start);
  v_survey_id := nullif(p->>'survey_id', '')::uuid;
  v_gen_ver := coalesce(nullif(p->>'generator_version', ''), '1.0.0');

  insert into public.weekly_plans (user_id, week_start, survey_id, generator_version)
  values (v_uid, v_week_start, v_survey_id, v_gen_ver)
  on conflict (user_id, week_start) do update set
    survey_id = excluded.survey_id,
    generator_version = excluded.generator_version,
    updated_at = now()
  returning id into v_plan_id;

  -- Eliminar solo días >= from_date que NO tengan ninguna sesión asociada.
  delete from public.plan_days pd
  where pd.plan_id = v_plan_id
    and pd.user_id = v_uid
    and pd.date >= v_from_date
    and not exists (
      select 1 from public.workout_sessions ws
      where ws.user_id = v_uid
        and (ws.plan_day_id = pd.id or ws.date = pd.date)
    );

  for v_day in select * from jsonb_array_elements(coalesce(p->'days', '[]'::jsonb)) loop
    v_day_date := (v_day->>'date')::date;
    if v_day_date < v_from_date then
      continue;
    end if;

    -- Si ya existe (fue preservado por tener sesión o ser pasado), no se sobreescribe.
    if exists (select 1 from public.plan_days pd where pd.plan_id = v_plan_id and pd.date = v_day_date) then
      continue;
    end if;

    insert into public.plan_days (
      plan_id, user_id, date, kind, template, title, sport_id, estimated_minutes, manually_edited
    ) values (
      v_plan_id,
      v_uid,
      v_day_date,
      (v_day->>'kind')::public.day_kind,
      nullif(v_day->>'template', ''),
      nullif(v_day->>'title', ''),
      nullif(v_day->>'sport_id', ''),
      nullif(v_day->>'estimated_minutes', '')::smallint,
      false
    )
    returning id into v_day_id;

    for v_ex in select * from jsonb_array_elements(coalesce(v_day->'exercises', '[]'::jsonb)) loop
      insert into public.plan_exercises (
        plan_day_id, user_id, position, exercise_id, slot_pattern, slot_type,
        sets, reps_min, reps_max, rest_seconds, suggested_weight_kg, progression_hint, note
      ) values (
        v_day_id,
        v_uid,
        (v_ex->>'position')::smallint,
        v_ex->>'exercise_id',
        nullif(v_ex->>'slot_pattern', '')::public.movement_pattern,
        (v_ex->>'slot_type')::public.slot_type,
        (v_ex->>'sets')::smallint,
        (v_ex->>'reps_min')::smallint,
        (v_ex->>'reps_max')::smallint,
        (v_ex->>'rest_seconds')::smallint,
        nullif(v_ex->>'suggested_weight_kg', '')::numeric(8,3),
        nullif(v_ex->>'progression_hint', ''),
        nullif(v_ex->>'note', '')
      );
    end loop;

    for v_cardio in select * from jsonb_array_elements(coalesce(v_day->'cardio_blocks', '[]'::jsonb)) loop
      insert into public.plan_cardio_blocks (
        plan_day_id, user_id, cardio_type, minutes, intensity, distance_km, auto_added
      ) values (
        v_day_id,
        v_uid,
        (v_cardio->>'cardio_type')::public.cardio_type,
        (v_cardio->>'minutes')::smallint,
        (v_cardio->>'intensity')::public.cardio_intensity,
        nullif(v_cardio->>'distance_km', '')::numeric(6,2),
        coalesce((v_cardio->>'auto_added')::boolean, false)
      );
    end loop;
  end loop;

  return v_plan_id;
end;
$$;

revoke execute on function public.save_week_plan(jsonb) from anon, public;
grant execute on function public.save_week_plan(jsonb) to authenticated;
