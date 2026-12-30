-- Una reacción por persona y publicación, no por el registro que dio origen al evento.
alter table public.reactions
  add column event_id uuid references public.feed_events(id) on delete cascade,
  alter column target_type drop not null,
  alter column target_id drop not null,
  add constraint reactions_have_target check (
	event_id is not null or (target_type is not null and target_id is not null)
  );

-- Conservar referencias antiguas sin publicación. Una meta puede tener dos eventos.
update public.reactions r
set event_id = (
  select e.id
  from public.feed_events e
  where e.couple_id = r.couple_id and e.actor_id = r.target_owner and e.ref_id = r.target_id
	and r.target_type::text = case e.type
	  when 'session_completed' then 'session'
	  when 'sport_logged' then 'sport'
	  when 'cardio_logged' then 'cardio'
	  when 'pr' then 'pr'
	  when 'goal_created' then 'goal'
	  when 'goal_achieved' then 'goal'
	end
  order by (e.created_at <= r.created_at) desc, e.created_at desc, e.id desc
  limit 1
);

create unique index reactions_event_user_unique on public.reactions (event_id, user_id);

drop policy reactions_insert on public.reactions;
create policy reactions_insert on public.reactions for insert to authenticated
  with check (
	user_id = (select auth.uid()) and couple_id = (select private.my_couple_id())
	and target_type is null and target_id is null
	and exists (
	  select 1 from public.feed_events e
	  where e.id = reactions.event_id and e.couple_id = reactions.couple_id
		and e.actor_id = reactions.target_owner
	)
  );

grant update (emoji) on public.reactions to authenticated;
create policy reactions_update on public.reactions for update to authenticated
  using (
	user_id = (select auth.uid()) and couple_id = (select private.my_couple_id())
	and event_id is not null
  );

create function public.toggle_feed_reaction(p_event_id uuid, p_emoji text)
returns table (owner_id uuid, active boolean)
language plpgsql security invoker set search_path = '' as $$
declare
  v_actor uuid;
  v_couple uuid;
  v_user uuid := auth.uid();
begin
  select e.actor_id, e.couple_id into v_actor, v_couple
  from public.feed_events e
  where e.id = p_event_id and e.couple_id = private.my_couple_id();
  if not found then return; end if;

  -- El conflicto bloquea la fila: repetir el mismo emoji lo quita y otro lo sustituye.
  insert into public.reactions as r (couple_id, user_id, event_id, target_owner, emoji)
  values (v_couple, v_user, p_event_id, v_actor, p_emoji)
  on conflict (event_id, user_id) do update set emoji = excluded.emoji
	where r.emoji <> excluded.emoji;
  if found then
	return query select v_actor, true;
  else
	delete from public.reactions where event_id = p_event_id and user_id = v_user;
	return query select v_actor, false;
  end if;
end;
$$;

revoke all on function public.toggle_feed_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_feed_reaction(uuid, text) to authenticated;