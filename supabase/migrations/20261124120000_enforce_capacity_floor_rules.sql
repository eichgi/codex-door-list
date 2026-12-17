-- Enforce sold-capacity floors at the database boundary. Registrations are the
-- canonical capacity consumer; ticket status intentionally does not participate.

alter table public.events
drop constraint events_max_capacity_positive;

alter table public.events
add constraint events_max_capacity_nonnegative check (max_capacity >= 0);

alter table public.ticket_types
drop constraint ticket_types_max_capacity_check;

alter table public.ticket_types
add constraint ticket_types_max_capacity_nonnegative check (max_capacity >= 0);

create or replace function public.enforce_event_capacity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allocated integer;
  sold integer;
  detail jsonb;
begin
  select coalesce(sum(max_capacity), 0)::integer into allocated
  from public.ticket_types
  where event_id = new.id;

  select coalesce(sum(quantity), 0)::integer into sold
  from public.registrations
  where event_id = new.id;

  if new.max_capacity < sold then
    detail := jsonb_build_object(
      'violations', jsonb_build_array(jsonb_build_object(
        'limit', 'event',
        'requested_capacity', new.max_capacity,
        'sold_count', sold
      ))
    );

    raise exception using
      errcode = 'P2001',
      message = 'CAPACITY_FLOOR_VIOLATION',
      detail = detail::text;
  end if;

  if allocated > new.max_capacity then
    raise exception using
      errcode = 'P2002',
      message = 'ALLOCATED_CAPACITY_EXCEEDS_EVENT_LIMIT';
  end if;

  return new;
end;
$$;

create or replace function public.enforce_ticket_type_capacity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  event_limit integer;
  allocated integer;
  sold integer;
  detail jsonb;
begin
  select max_capacity into event_limit
  from public.events
  where id = new.event_id
  for update;

  if event_limit is null then
    raise exception using
      errcode = 'P2002',
      message = 'EVENT_NOT_AVAILABLE';
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(sum(quantity), 0)::integer into sold
    from public.registrations
    where ticket_type_id = new.id;

    if new.max_capacity < sold then
      detail := jsonb_build_object(
        'violations', jsonb_build_array(jsonb_build_object(
          'limit', 'ticket_type',
          'ticket_type_id', new.id,
          'ticket_type_name', new.name,
          'requested_capacity', new.max_capacity,
          'sold_count', sold
        ))
      );

      raise exception using
        errcode = 'P2001',
        message = 'CAPACITY_FLOOR_VIOLATION',
        detail = detail::text;
    end if;
  end if;

  select coalesce(sum(max_capacity), 0)::integer into allocated
  from public.ticket_types
  where event_id = new.event_id
    and (tg_op = 'INSERT' or id <> new.id);

  if allocated + new.max_capacity > event_limit then
    raise exception using
      errcode = 'P2002',
      message = 'ALLOCATED_CAPACITY_EXCEEDS_EVENT_LIMIT';
  end if;

  return new;
end;
$$;

create or replace function public.enforce_registration_capacity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  selected_type public.ticket_types%rowtype;
  event_limit integer;
  type_sold integer;
  event_sold integer;
begin
  select * into selected_type
  from public.ticket_types
  where id = new.ticket_type_id
  for update;

  if not found or selected_type.event_id <> new.event_id then
    raise exception using
      errcode = 'P2002',
      message = 'TICKET_TYPE_INVALID';
  end if;

  select max_capacity into event_limit
  from public.events
  where id = new.event_id
  for update;

  select coalesce(sum(quantity), 0)::integer into type_sold
  from public.registrations
  where ticket_type_id = new.ticket_type_id
    and (tg_op = 'INSERT' or id <> new.id);

  select coalesce(sum(quantity), 0)::integer into event_sold
  from public.registrations
  where event_id = new.event_id
    and (tg_op = 'INSERT' or id <> new.id);

  if type_sold + new.quantity > selected_type.max_capacity
    or event_sold + new.quantity > event_limit then
    raise exception using
      errcode = 'P1006',
      message = 'TICKET_UNAVAILABLE';
  end if;

  return new;
end;
$$;

create function public.enforce_event_publication_capacity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published'
    and (tg_op = 'INSERT' or old.status is distinct from 'published')
    and not exists (
      select 1
      from public.ticket_types as ticket_type
      where ticket_type.event_id = new.id
        and ticket_type.max_capacity > coalesce((
          select sum(registration.quantity)
          from public.registrations as registration
          where registration.ticket_type_id = ticket_type.id
        ), 0)
    ) then
    raise exception using
      errcode = 'P2003',
      message = 'EVENT_REQUIRES_AVAILABLE_TICKET_TYPE';
  end if;

  return new;
end;
$$;

create trigger events_publication_capacity_guard
before insert or update of status on public.events
for each row execute function public.enforce_event_publication_capacity();

create or replace function public.register_for_event(
  p_event_id uuid,
  p_ticket_type_id uuid,
  p_buyer_name text,
  p_buyer_email text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_type public.ticket_types%rowtype;
  selected_event public.events%rowtype;
  type_sold integer;
  event_sold integer;
  registration_id uuid;
  ticket_code text;
  clean_name text := btrim(coalesce(p_buyer_name, ''));
  clean_email text := lower(btrim(coalesce(p_buyer_email, '')));
begin
  if char_length(clean_name) < 2 or char_length(clean_name) > 120 then
    raise exception using errcode = 'P1001', message = 'INVALID_NAME';
  end if;

  if char_length(clean_email) > 254
    or clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception using errcode = 'P1002', message = 'INVALID_EMAIL';
  end if;

  select * into selected_type
  from public.ticket_types
  where id = p_ticket_type_id and event_id = p_event_id
  for update;

  if not found then
    raise exception using errcode = 'P1003', message = 'TICKET_TYPE_INVALID';
  end if;

  select * into selected_event
  from public.events
  where id = p_event_id
  for update;

  if not found
    or selected_event.status <> 'published'
    or (selected_event.starts_at at time zone 'America/Mexico_City')::date
      < (now() at time zone 'America/Mexico_City')::date then
    raise exception using errcode = 'P1004', message = 'EVENT_UNAVAILABLE';
  end if;

  if exists (
    select 1
    from public.registrations
    where event_id = p_event_id
      and lower(btrim(buyer_email)) = clean_email
  ) then
    raise exception using errcode = 'P1005', message = 'EMAIL_ALREADY_REGISTERED';
  end if;

  select coalesce(sum(quantity), 0)::integer into type_sold
  from public.registrations
  where ticket_type_id = p_ticket_type_id;

  select coalesce(sum(quantity), 0)::integer into event_sold
  from public.registrations
  where event_id = p_event_id;

  if type_sold >= selected_type.max_capacity
    or event_sold >= selected_event.max_capacity then
    raise exception using errcode = 'P1006', message = 'TICKET_UNAVAILABLE';
  end if;

  begin
    insert into public.registrations (
      event_id,
      ticket_type_id,
      buyer_name,
      buyer_email,
      quantity
    ) values (
      p_event_id,
      p_ticket_type_id,
      clean_name,
      clean_email,
      1
    )
    returning id into registration_id;
  exception
    when unique_violation then
      raise exception using errcode = 'P1005', message = 'EMAIL_ALREADY_REGISTERED';
  end;

  select code into strict ticket_code
  from public.tickets
  where ticket_sale_id = registration_id;

  return ticket_code;
end;
$$;

create function public.update_event_capacity_limits(
  p_event_id uuid,
  p_event_max_capacity integer default null,
  p_ticket_type_limits jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  selected_event public.events%rowtype;
  proposed_event_capacity integer;
  requested_type_count integer;
  matched_type_count integer;
  event_sold integer;
  final_allocated integer;
  violations jsonb := '[]'::jsonb;
  requested_type record;
begin
  if p_ticket_type_limits is null
    or jsonb_typeof(p_ticket_type_limits) <> 'array'
    or p_event_max_capacity < 0 then
    raise exception using errcode = 'P2002', message = 'INVALID_CAPACITY_LIMITS';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_ticket_type_limits) as item
    where jsonb_typeof(item) <> 'object'
      or not (item ? 'ticket_type_id')
      or not (item ? 'max_capacity')
      or jsonb_typeof(item -> 'max_capacity') <> 'number'
      or (item ->> 'max_capacity') !~ '^[0-9]+$'
  ) then
    raise exception using errcode = 'P2002', message = 'INVALID_CAPACITY_LIMITS';
  end if;

  select count(*)::integer into requested_type_count
  from jsonb_array_elements(p_ticket_type_limits);

  if requested_type_count <> (
    select count(distinct item ->> 'ticket_type_id')
    from jsonb_array_elements(p_ticket_type_limits) as item
  ) then
    raise exception using errcode = 'P2002', message = 'DUPLICATE_TICKET_TYPE_LIMIT';
  end if;

  perform 1
  from public.ticket_types
  where event_id = p_event_id
    and id in (
      select (item ->> 'ticket_type_id')::uuid
      from jsonb_array_elements(p_ticket_type_limits) as item
    )
  order by id
  for update;

  get diagnostics matched_type_count = row_count;
  if matched_type_count <> requested_type_count then
    raise exception using errcode = 'P2002', message = 'TICKET_TYPE_INVALID';
  end if;

  select * into selected_event
  from public.events
  where id = p_event_id
  for update;

  if not found then
    raise exception using errcode = 'P2002', message = 'EVENT_NOT_AVAILABLE';
  end if;

  proposed_event_capacity := coalesce(
    p_event_max_capacity,
    selected_event.max_capacity
  );

  select coalesce(sum(quantity), 0)::integer into event_sold
  from public.registrations
  where event_id = p_event_id;

  if proposed_event_capacity < event_sold then
    violations := violations || jsonb_build_array(jsonb_build_object(
      'limit', 'event',
      'requested_capacity', proposed_event_capacity,
      'sold_count', event_sold
    ));
  end if;

  for requested_type in
    select
      ticket_type.id,
      ticket_type.name,
      (item ->> 'max_capacity')::integer as max_capacity,
      coalesce(sum(registration.quantity), 0)::integer as sold_count
    from jsonb_array_elements(p_ticket_type_limits) as item
    join public.ticket_types as ticket_type
      on ticket_type.id = (item ->> 'ticket_type_id')::uuid
    left join public.registrations as registration
      on registration.ticket_type_id = ticket_type.id
    group by ticket_type.id, ticket_type.name, item
    order by ticket_type.id
  loop
    if requested_type.max_capacity < requested_type.sold_count then
      violations := violations || jsonb_build_array(jsonb_build_object(
        'limit', 'ticket_type',
        'ticket_type_id', requested_type.id,
        'ticket_type_name', requested_type.name,
        'requested_capacity', requested_type.max_capacity,
        'sold_count', requested_type.sold_count
      ));
    end if;
  end loop;

  if jsonb_array_length(violations) > 0 then
    raise exception using
      errcode = 'P2001',
      message = 'CAPACITY_FLOOR_VIOLATION',
      detail = jsonb_build_object('violations', violations)::text;
  end if;

  select coalesce(sum(coalesce(
    requested.max_capacity,
    ticket_type.max_capacity
  )), 0)::integer into final_allocated
  from public.ticket_types as ticket_type
  left join (
    select
      (item ->> 'ticket_type_id')::uuid as ticket_type_id,
      (item ->> 'max_capacity')::integer as max_capacity
    from jsonb_array_elements(p_ticket_type_limits) as item
  ) as requested on requested.ticket_type_id = ticket_type.id
  where ticket_type.event_id = p_event_id;

  if final_allocated > proposed_event_capacity then
    raise exception using
      errcode = 'P2002',
      message = 'ALLOCATED_CAPACITY_EXCEEDS_EVENT_LIMIT';
  end if;

  if proposed_event_capacity < selected_event.max_capacity then
    update public.ticket_types as ticket_type
    set max_capacity = requested.max_capacity
    from (
      select
        (item ->> 'ticket_type_id')::uuid as ticket_type_id,
        (item ->> 'max_capacity')::integer as max_capacity
      from jsonb_array_elements(p_ticket_type_limits) as item
    ) as requested
    where ticket_type.id = requested.ticket_type_id
      and ticket_type.max_capacity is distinct from requested.max_capacity;

    update public.events
    set max_capacity = proposed_event_capacity
    where id = p_event_id
      and max_capacity is distinct from proposed_event_capacity;
  else
    update public.events
    set max_capacity = proposed_event_capacity
    where id = p_event_id
      and max_capacity is distinct from proposed_event_capacity;

    update public.ticket_types as ticket_type
    set max_capacity = requested.max_capacity
    from (
      select
        (item ->> 'ticket_type_id')::uuid as ticket_type_id,
        (item ->> 'max_capacity')::integer as max_capacity
      from jsonb_array_elements(p_ticket_type_limits) as item
    ) as requested
    where ticket_type.id = requested.ticket_type_id
      and ticket_type.max_capacity is distinct from requested.max_capacity;
  end if;

  return jsonb_build_object(
    'event_id', p_event_id,
    'event_max_capacity', proposed_event_capacity,
    'ticket_type_limits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'ticket_type_id', (item ->> 'ticket_type_id')::uuid,
        'max_capacity', (item ->> 'max_capacity')::integer
      ) order by item ->> 'ticket_type_id')
      from jsonb_array_elements(p_ticket_type_limits) as item
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.update_event_capacity_limits(uuid, integer, jsonb)
from public;
revoke all on function public.update_event_capacity_limits(uuid, integer, jsonb)
from anon, service_role;
grant execute on function public.update_event_capacity_limits(uuid, integer, jsonb)
to authenticated;

notify pgrst, 'reload schema';
