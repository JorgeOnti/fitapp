-- =========================================================
-- 0002_private_helpers.sql
-- =========================================================
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.my_couple_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.couple_id from public.profiles p where p.id = (select auth.uid())
$$;

create or replace function private.partner_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
  where p.couple_id = private.my_couple_id() and p.id <> (select auth.uid())
$$;

create or replace function private.is_couple_member(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select target = (select auth.uid()) or target = private.partner_id()
$$;

create or replace function private.can_read_scoped(owner uuid, scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select owner = (select auth.uid())
      or (owner = private.partner_id() and coalesce((
            select case scope
                     when 'body'      then s.share_body
                     when 'food'      then s.share_food
                     when 'health'    then s.share_health_notes
                     when 'wellbeing' then s.share_wellbeing
                   end
            from public.privacy_settings s where s.user_id = owner), false))
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
