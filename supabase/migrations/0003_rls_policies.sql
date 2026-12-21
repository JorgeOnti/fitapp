-- =========================================================
-- 0003_rls_policies.sql
-- =========================================================

-- Habilitar RLS en TODAS las tablas de public
alter table public.couples              enable row level security;
alter table public.profiles             enable row level security;
alter table public.privacy_settings     enable row level security;
alter table public.exercises            enable row level security;
alter table public.favorites            enable row level security;
alter table public.sports               enable row level security;
alter table public.weekly_surveys       enable row level security;
alter table public.survey_pains         enable row level security;
alter table public.weekly_plans         enable row level security;
alter table public.plan_days            enable row level security;
alter table public.plan_exercises       enable row level security;
alter table public.plan_cardio_blocks   enable row level security;
alter table public.shared_day_proposals enable row level security;
alter table public.workout_sessions     enable row level security;
alter table public.session_exercises    enable row level security;
alter table public.sets                 enable row level security;
alter table public.cardio_logs          enable row level security;
alter table public.sport_logs           enable row level security;
alter table public.personal_records     enable row level security;
alter table public.checkin_wellbeing    enable row level security;
alter table public.checkin_food         enable row level security;
alter table public.nutrition_settings   enable row level security;
alter table public.health_notes         enable row level security;
alter table public.body_weights         enable row level security;
alter table public.body_measurements    enable row level security;
alter table public.wildcards            enable row level security;
alter table public.reactions            enable row level security;
alter table public.motivation_messages  enable row level security;
alter table public.message_views        enable row level security;
alter table public.nudges               enable row level security;
alter table public.team_goals           enable row level security;
alter table public.feed_events          enable row level security;
alter table public.achievements         enable row level security;
alter table public.push_subscriptions   enable row level security;
alter table public.push_log             enable row level security;

-- ---------- couples ----------
create policy couples_select on public.couples for select to authenticated
  using ( id = (select private.my_couple_id()) );
create policy couples_update on public.couples for update to authenticated
  using ( id = (select private.my_couple_id()) )
  with check ( id = (select private.my_couple_id()) );

-- ---------- profiles ----------
create policy profiles_select on public.profiles for select to authenticated
  using ( couple_id = (select private.my_couple_id()) );
create policy profiles_update on public.profiles for update to authenticated
  using ( id = (select auth.uid()) )
  with check ( id = (select auth.uid()) );

-- ---------- privacy_settings ----------
create policy privacy_select on public.privacy_settings for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy privacy_update on public.privacy_settings for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid()) );

-- ---------- exercises / sports (P5) ----------
create policy exercises_select on public.exercises for select to authenticated
  using ( owner_id is null or (select private.is_couple_member(owner_id)) );
create policy exercises_insert on public.exercises for insert to authenticated
  with check ( owner_id = (select auth.uid()) );
create policy exercises_update on public.exercises for update to authenticated
  using ( owner_id = (select auth.uid()) )
  with check ( owner_id = (select auth.uid()) );
create policy exercises_delete on public.exercises for delete to authenticated
  using ( owner_id = (select auth.uid()) );

create policy sports_select on public.sports for select to authenticated
  using ( owner_id is null or (select private.is_couple_member(owner_id)) );
create policy sports_insert on public.sports for insert to authenticated
  with check ( owner_id = (select auth.uid()) );
create policy sports_update on public.sports for update to authenticated
  using ( owner_id = (select auth.uid()) )
  with check ( owner_id = (select auth.uid()) );
create policy sports_delete on public.sports for delete to authenticated
  using ( owner_id = (select auth.uid()) );

-- ---------- Solo dueño (P4): favorites, push_subscriptions, message_views ----------
create policy favorites_select on public.favorites for select to authenticated
  using ( user_id = (select auth.uid()) );
create policy favorites_insert on public.favorites for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy favorites_delete on public.favorites for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy push_sub_select on public.push_subscriptions for select to authenticated
  using ( user_id = (select auth.uid()) );
create policy push_sub_insert on public.push_subscriptions for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy push_sub_update on public.push_subscriptions for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid()) );
create policy push_sub_delete on public.push_subscriptions for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy msg_views_select on public.message_views for select to authenticated
  using ( recipient_id = (select auth.uid()) );
create policy msg_views_insert on public.message_views for insert to authenticated
  with check ( recipient_id = (select auth.uid()) );
create policy msg_views_delete on public.message_views for delete to authenticated
  using ( recipient_id = (select auth.uid()) );

-- ---------- Compartidas con dueño (P1) ----------
create policy ws_select on public.weekly_surveys for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy ws_insert on public.weekly_surveys for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy ws_update on public.weekly_surveys for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy ws_delete on public.weekly_surveys for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy wp_select on public.weekly_plans for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy wp_insert on public.weekly_plans for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy wp_update on public.weekly_plans for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy wp_delete on public.weekly_plans for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy pd_select on public.plan_days for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy pd_insert on public.plan_days for insert to authenticated
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.weekly_plans w where w.id = plan_id and w.user_id = (select auth.uid())) );
create policy pd_update on public.plan_days for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.weekly_plans w where w.id = plan_id and w.user_id = (select auth.uid())) );
create policy pd_delete on public.plan_days for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy pe_select on public.plan_exercises for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy pe_insert on public.plan_exercises for insert to authenticated
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.plan_days d where d.id = plan_day_id and d.user_id = (select auth.uid())) );
create policy pe_update on public.plan_exercises for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.plan_days d where d.id = plan_day_id and d.user_id = (select auth.uid())) );
create policy pe_delete on public.plan_exercises for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy pcb_select on public.plan_cardio_blocks for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy pcb_insert on public.plan_cardio_blocks for insert to authenticated
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.plan_days d where d.id = plan_day_id and d.user_id = (select auth.uid())) );
create policy pcb_update on public.plan_cardio_blocks for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.plan_days d where d.id = plan_day_id and d.user_id = (select auth.uid())) );
create policy pcb_delete on public.plan_cardio_blocks for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy sess_select on public.workout_sessions for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy sess_insert on public.workout_sessions for insert to authenticated
  with check ( user_id = (select auth.uid())
    and (plan_day_id is null or exists (select 1 from public.plan_days d where d.id = plan_day_id and d.user_id = (select auth.uid()))) );
create policy sess_update on public.workout_sessions for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid())
    and (plan_day_id is null or exists (select 1 from public.plan_days d where d.id = plan_day_id and d.user_id = (select auth.uid()))) );
create policy sess_delete on public.workout_sessions for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy se_select on public.session_exercises for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy se_insert on public.session_exercises for insert to authenticated
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid())) );
create policy se_update on public.session_exercises for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid())) );
create policy se_delete on public.session_exercises for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy sets_select on public.sets for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy sets_insert on public.sets for insert to authenticated
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
    and exists (select 1 from public.session_exercises se where se.id = session_exercise_id and se.session_id = session_id and se.user_id = (select auth.uid())) );
create policy sets_update on public.sets for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
    and exists (select 1 from public.session_exercises se where se.id = session_exercise_id and se.session_id = session_id and se.user_id = (select auth.uid())) );
create policy sets_delete on public.sets for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy cardio_select on public.cardio_logs for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy cardio_insert on public.cardio_logs for insert to authenticated
  with check ( user_id = (select auth.uid())
    and (session_id is null or exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid()))) );
create policy cardio_update on public.cardio_logs for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid())
    and (session_id is null or exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid()))) );
create policy cardio_delete on public.cardio_logs for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy sport_logs_select on public.sport_logs for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy sport_logs_insert on public.sport_logs for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy sport_logs_update on public.sport_logs for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy sport_logs_delete on public.sport_logs for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy pr_select on public.personal_records for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy pr_insert on public.personal_records for insert to authenticated
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid())) );
create policy pr_update on public.personal_records for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid())) );
create policy pr_delete on public.personal_records for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy wildcards_select on public.wildcards for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy wildcards_insert on public.wildcards for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy wildcards_delete on public.wildcards for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy achievements_select on public.achievements for select to authenticated
  using ( (select private.is_couple_member(user_id)) );
create policy achievements_insert on public.achievements for insert to authenticated
  with check ( user_id = (select auth.uid()) );

-- ---------- Con alcance de privacidad (P2) ----------
create policy sp_select on public.survey_pains for select to authenticated
  using ( (select private.can_read_scoped(user_id, 'health')) );
create policy sp_insert on public.survey_pains for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy sp_update on public.survey_pains for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy sp_delete on public.survey_pains for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy hn_select on public.health_notes for select to authenticated
  using ( (select private.can_read_scoped(user_id, 'health')) );
create policy hn_insert on public.health_notes for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy hn_update on public.health_notes for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy hn_delete on public.health_notes for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy bw_select on public.body_weights for select to authenticated
  using ( (select private.can_read_scoped(user_id, 'body')) );
create policy bw_insert on public.body_weights for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy bw_update on public.body_weights for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy bw_delete on public.body_weights for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy bm_select on public.body_measurements for select to authenticated
  using ( (select private.can_read_scoped(user_id, 'body')) );
create policy bm_insert on public.body_measurements for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy bm_update on public.body_measurements for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy bm_delete on public.body_measurements for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy cf_select on public.checkin_food for select to authenticated
  using ( (select private.can_read_scoped(user_id, 'food')) );
create policy cf_insert on public.checkin_food for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy cf_update on public.checkin_food for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy cf_delete on public.checkin_food for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy ns_select on public.nutrition_settings for select to authenticated
  using ( (select private.can_read_scoped(user_id, 'food')) );
create policy ns_insert on public.nutrition_settings for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy ns_update on public.nutrition_settings for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy ns_delete on public.nutrition_settings for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy cw_select on public.checkin_wellbeing for select to authenticated
  using ( (select private.can_read_scoped(user_id, 'wellbeing')) );
create policy cw_insert on public.checkin_wellbeing for insert to authenticated
  with check ( user_id = (select auth.uid()) );
create policy cw_update on public.checkin_wellbeing for update to authenticated
  using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy cw_delete on public.checkin_wellbeing for delete to authenticated
  using ( user_id = (select auth.uid()) );

-- ---------- De pareja (P3) ----------
create policy reactions_select on public.reactions for select to authenticated
  using ( couple_id = (select private.my_couple_id()) );
create policy reactions_insert on public.reactions for insert to authenticated
  with check ( couple_id = (select private.my_couple_id())
    and user_id = (select auth.uid())
    and target_owner = (select private.partner_id()) );
create policy reactions_delete on public.reactions for delete to authenticated
  using ( user_id = (select auth.uid()) );

create policy mm_select on public.motivation_messages for select to authenticated
  using ( couple_id = (select private.my_couple_id()) );
create policy mm_insert on public.motivation_messages for insert to authenticated
  with check ( couple_id = (select private.my_couple_id()) and author_id = (select auth.uid()) );
create policy mm_update on public.motivation_messages for update to authenticated
  using ( author_id = (select auth.uid()) )
  with check ( couple_id = (select private.my_couple_id()) and author_id = (select auth.uid()) );
create policy mm_delete on public.motivation_messages for delete to authenticated
  using ( author_id = (select auth.uid()) );

create policy nudges_select on public.nudges for select to authenticated
  using ( couple_id = (select private.my_couple_id()) );
create policy nudges_insert on public.nudges for insert to authenticated
  with check ( couple_id = (select private.my_couple_id())
    and from_id = (select auth.uid())
    and to_id = (select private.partner_id()) );

create policy goals_select on public.team_goals for select to authenticated
  using ( couple_id = (select private.my_couple_id()) );
create policy goals_insert on public.team_goals for insert to authenticated
  with check ( couple_id = (select private.my_couple_id()) and created_by = (select auth.uid()) );
create policy goals_update on public.team_goals for update to authenticated
  using ( couple_id = (select private.my_couple_id()) )
  with check ( couple_id = (select private.my_couple_id()) );

create policy sdp_select on public.shared_day_proposals for select to authenticated
  using ( couple_id = (select private.my_couple_id()) );
create policy sdp_insert on public.shared_day_proposals for insert to authenticated
  with check ( couple_id = (select private.my_couple_id()) and proposed_by = (select auth.uid()) );
create policy sdp_update on public.shared_day_proposals for update to authenticated
  using ( couple_id = (select private.my_couple_id()) )
  with check ( couple_id = (select private.my_couple_id()) );

create policy feed_select on public.feed_events for select to authenticated
  using ( couple_id = (select private.my_couple_id()) );
create policy feed_insert on public.feed_events for insert to authenticated
  with check ( couple_id = (select private.my_couple_id()) and actor_id = (select auth.uid()) );
create policy feed_delete on public.feed_events for delete to authenticated
  using ( actor_id = (select auth.uid()) );

-- ---------- Grants mínimos de la Data API (A §6.5) ----------
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select, insert, update, delete on
  public.exercises,
  public.sports,
  public.favorites,
  public.weekly_surveys,
  public.survey_pains,
  public.weekly_plans,
  public.plan_days,
  public.plan_exercises,
  public.plan_cardio_blocks,
  public.workout_sessions,
  public.session_exercises,
  public.sets,
  public.cardio_logs,
  public.sport_logs,
  public.personal_records,
  public.checkin_wellbeing,
  public.checkin_food,
  public.nutrition_settings,
  public.health_notes,
  public.body_weights,
  public.body_measurements,
  public.motivation_messages,
  public.push_subscriptions
to authenticated;

grant select on public.couples, public.profiles, public.privacy_settings to authenticated;
grant update (name, timezone, wildcards_per_month) on public.couples to authenticated;
grant update (
  display_name, avatar_emoji, accent_color, weight_unit, theme, water_goal_ml, auto_cardio,
  reactions, notify_partner_done, notify_reactions, notify_nudges, notify_goals,
  notify_survey, quiet_start, quiet_end, onboarded_at
) on public.profiles to authenticated;
grant update (share_body, share_food, share_health_notes, share_wellbeing, updated_at)
  on public.privacy_settings to authenticated;

grant select, insert, delete on public.wildcards, public.reactions, public.message_views to authenticated;
grant select, insert on public.nudges, public.achievements to authenticated;
grant select, insert, update on public.team_goals, public.shared_day_proposals to authenticated;
grant select, insert, delete on public.feed_events to authenticated;
-- public.push_log queda sin ningun grant para anon ni authenticated (P6).
