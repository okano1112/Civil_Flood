begin;

create table public.bimclub_admin_members (
  email text primary key check (
    char_length(email) between 3 and 254 and email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+$'
  ),
  role text not null check (role in ('owner', 'operator', 'viewer'))
);

create table public.bimclub_admin_settings (
  singleton boolean primary key check (singleton),
  broadcast_enabled boolean not null
);

insert into public.bimclub_admin_settings values (true, true);

create table public.bimclub_admin_events (
  id uuid primary key,
  created_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  kind text not null,
  actor_id uuid not null,
  actor_email text not null check (char_length(actor_email) between 3 and 254),
  scenario text,
  status text not null,
  line_request_id text check (char_length(line_request_id) <= 128),
  error text check (char_length(error) <= 128),
  member_email text check (char_length(member_email) between 3 and 254),
  member_role text check (member_role in ('owner', 'operator', 'viewer')),
  member_role_before text check (member_role_before in ('owner', 'operator', 'viewer')),
  setting_enabled boolean,
  message jsonb,
  lease uuid,
  lease_until timestamptz,
  check ((lease is null) = (lease_until is null)),
  check (
    (kind = 'broadcast'
      and scenario is not null and scenario in ('warning', 'overflow', 'daily')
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
  )
);

create index bimclub_admin_events_newest on public.bimclub_admin_events (created_at desc, id desc);

alter table public.bimclub_admin_members enable row level security;
alter table public.bimclub_admin_events enable row level security;
alter table public.bimclub_admin_settings enable row level security;
revoke all on public.bimclub_admin_members, public.bimclub_admin_events, public.bimclub_admin_settings
  from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.bimclub_admin_members to service_role;
grant select, insert, update on public.bimclub_admin_events to service_role;
grant select, update on public.bimclub_admin_settings to service_role;

create function public.bimclub_set_admin_member(
  p_email text, p_role text, p_actor_id uuid, p_actor_email text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  previous_role text;
begin
  if p_email is null or char_length(p_email) not between 3 and 254
    or p_email <> lower(p_email) or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+$'
    or (p_role is not null and p_role not in ('owner', 'operator', 'viewer')) then
    raise exception 'Invalid admin member' using errcode = '22023';
  end if;

  -- Serializes invitations and removals even before a membership row exists.
  perform pg_advisory_xact_lock(hashtextextended(p_email, 477013));
  select m.role into previous_role from public.bimclub_admin_members m where m.email = p_email;
  if previous_role is distinct from p_role then
    if p_role is null then
      delete from public.bimclub_admin_members where email = p_email;
    else
      insert into public.bimclub_admin_members (email, role) values (p_email, p_role)
        on conflict (email) do update set role = excluded.role;
    end if;
    insert into public.bimclub_admin_events (
      id, kind, actor_id, actor_email, status, completed_at, member_email, member_role, member_role_before
    ) values (
      gen_random_uuid(), 'member', p_actor_id, p_actor_email,
      case when p_role is null then 'removed' else 'updated' end,
      clock_timestamp(), p_email, p_role, previous_role
    );
  end if;
  return jsonb_build_object('email', p_email, 'role', p_role);
end;
$$;

create function public.bimclub_set_broadcast_setting(p_enabled boolean, p_actor_id uuid, p_actor_email text)
returns boolean
language plpgsql security invoker set search_path = ''
as $$
declare
  previous_setting boolean;
begin
  if p_enabled is null then
    raise exception 'Missing Broadcast setting' using errcode = '22023';
  end if;
  select broadcast_enabled into strict previous_setting from public.bimclub_admin_settings where singleton for update;
  if previous_setting is distinct from p_enabled then
    update public.bimclub_admin_settings set broadcast_enabled = p_enabled where singleton;
    insert into public.bimclub_admin_events (id, kind, actor_id, actor_email, status, completed_at, setting_enabled)
      values (gen_random_uuid(), 'setting', p_actor_id, p_actor_email, 'updated', clock_timestamp(), p_enabled);
  end if;
  return p_enabled;
end;
$$;

create function public.bimclub_reserve_broadcast(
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
  if existing.kind <> 'broadcast' or existing.actor_id <> p_actor_id or existing.scenario <> p_scenario then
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

create function public.bimclub_complete_broadcast(
  p_id uuid, p_lease uuid, p_status text, p_line_request_id text, p_error text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  saved public.bimclub_admin_events%rowtype;
begin
  if p_status is null or p_status not in ('accepted', 'rejected', 'unknown') then
    raise exception 'Invalid delivery status' using errcode = '22023';
  end if;
  update public.bimclub_admin_events
    set status = p_status, line_request_id = p_line_request_id, error = p_error,
      lease = null, lease_until = null, completed_at = clock_timestamp()
    where id = p_id and kind = 'broadcast' and status in ('pending', 'unknown') and lease = p_lease
    returning * into saved;
  if not found then
    raise exception 'Broadcast attempt is no longer current' using errcode = '23505';
  end if;
  return to_jsonb(saved) - array['actor_id', 'message', 'lease', 'lease_until'];
end;
$$;

revoke execute on function public.bimclub_set_admin_member(text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.bimclub_set_broadcast_setting(boolean, uuid, text) from public, anon, authenticated;
revoke execute on function public.bimclub_reserve_broadcast(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.bimclub_complete_broadcast(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.bimclub_set_admin_member(text, text, uuid, text) to service_role;
grant execute on function public.bimclub_set_broadcast_setting(boolean, uuid, text) to service_role;
grant execute on function public.bimclub_reserve_broadcast(uuid, uuid, text, text, jsonb) to service_role;
grant execute on function public.bimclub_complete_broadcast(uuid, uuid, text, text, text) to service_role;

commit;
