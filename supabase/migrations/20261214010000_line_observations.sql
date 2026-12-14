begin;

-- The initial migration left PostgreSQL to name the multi-column event check.
-- Resolve that check only, preserving every other constraint and existing row.
do $$
declare
  old_check name;
begin
  select conname into strict old_check
  from pg_constraint
  where conrelid = 'public.bimclub_admin_events'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%scenario%'
    and pg_get_constraintdef(oid) like '%broadcast%';
  execute format('alter table public.bimclub_admin_events drop constraint %I', old_check);
end;
$$;

alter table public.bimclub_admin_events add constraint bimclub_admin_event_shape check (
    (kind = 'broadcast'
      and scenario is not null and scenario in ('warning', 'overflow', 'daily', 'live')
      and status in ('pending', 'unknown', 'accepted', 'rejected')
      and message is not null and message ->> 'type' is not distinct from 'flex'
      and octet_length(message::text) <= 131072
      and member_email is null and member_role is null and member_role_before is null and setting_enabled is null)
    or
    (kind = 'member' and status in ('updated', 'removed') and member_email is not null
      and (status = 'removed') = (member_role is null)
      and scenario is null and line_request_id is null and error is null and message is null and lease is null
      and setting_enabled is null)
    or
    (kind = 'setting' and status = 'updated' and setting_enabled is not null
      and scenario is null and line_request_id is null and error is null and message is null and lease is null
      and member_email is null and member_role is null and member_role_before is null)
  );

-- An idempotency key is valid for the original payload only. REPLACE preserves the existing grants.
create or replace function public.bimclub_reserve_broadcast(
  p_id uuid, p_actor_id uuid, p_actor_email text, p_scenario text, p_message jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  existing public.bimclub_admin_events%rowtype;
  claimed boolean := false;
  checked_at timestamptz;
  enabled boolean;
begin
  select broadcast_enabled into strict enabled from public.bimclub_admin_settings where singleton for share;
  if not enabled then
    raise exception 'Broadcast is paused' using errcode = 'PT409';
  end if;

  insert into public.bimclub_admin_events (id, kind, actor_id, actor_email, scenario, status, message)
    values (p_id, 'broadcast', p_actor_id, p_actor_email, p_scenario, 'pending', p_message)
    on conflict (id) do nothing;
  select * into strict existing from public.bimclub_admin_events where id = p_id for update;
  if existing.kind <> 'broadcast' or existing.actor_id <> p_actor_id or existing.scenario <> p_scenario
    or existing.message is distinct from p_message then
    raise exception 'Operation already exists' using errcode = '23505';
  end if;
  checked_at := clock_timestamp();
  if existing.status in ('pending', 'unknown')
    and (existing.lease_until is null or existing.lease_until <= checked_at)
    -- Keep the full delivery lease within LINE's 24-hour retry window.
    and checked_at + interval '30 seconds' < existing.created_at + interval '24 hours' then
    update public.bimclub_admin_events set lease = gen_random_uuid(), lease_until = checked_at + interval '30 seconds'
      where id = p_id returning * into existing;
    claimed := true;
  end if;
  return jsonb_build_object(
    'claimed', claimed,
    'event', to_jsonb(existing) - array['actor_id', 'message', 'lease', 'lease_until'],
    'lease', case when claimed then existing.lease end,
    'message', case when claimed then existing.message end
  );
end;
$$;

commit;
