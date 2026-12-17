begin;
select plan(10);

insert into auth.users (id, email) values
  ('40000000-0000-4000-8000-000000000001', 'rpc-owner@example.com'),
  ('40000000-0000-4000-8000-000000000002', 'rpc-other@example.com');
insert into public.events (id, owner_id, title, venue, starts_at, max_capacity)
values ('40000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000001', 'Evento', 'Sede', now() + interval '7 days', 6);
insert into public.ticket_types (id, event_id, name, max_capacity) values
  ('40000000-0000-4000-8000-000000000021', '40000000-0000-4000-8000-000000000011', 'General', 3),
  ('40000000-0000-4000-8000-000000000022', '40000000-0000-4000-8000-000000000011', 'VIP', 3);
insert into public.registrations (event_id, ticket_type_id, buyer_name, buyer_email, quantity) values
  ('40000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000021', 'Ana', 'ana-rpc@example.com', 2),
  ('40000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000022', 'Luis', 'luis-rpc@example.com', 2);

select ok(has_function_privilege('authenticated', 'public.update_event_capacity_limits(uuid, integer, jsonb)', 'EXECUTE'), 'authenticated may execute the RPC');
select ok(not has_function_privilege('anon', 'public.update_event_capacity_limits(uuid, integer, jsonb)', 'EXECUTE'), 'anon may not execute the RPC');
select ok(not has_function_privilege('service_role', 'public.update_event_capacity_limits(uuid, integer, jsonb)', 'EXECUTE'), 'service_role may not execute the authenticated-only RPC');

set local role authenticated;
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000002', true);
select throws_ok(
  $$select public.update_event_capacity_limits('40000000-0000-4000-8000-000000000011', 4, '[]')$$,
  'P2002', 'EVENT_NOT_AVAILABLE',
  'RLS denies an organizer who does not own the event'
);

select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000001', true);
select throws_ok(
  $$update public.ticket_types set max_capacity = 1 where id = '40000000-0000-4000-8000-000000000021'$$,
  'P2001', 'CAPACITY_FLOOR_VIOLATION',
  'authorized direct DML is protected by the same floor'
);
select throws_ok(
  $$select public.update_event_capacity_limits(
    '40000000-0000-4000-8000-000000000011', 3,
    '[{"ticket_type_id":"40000000-0000-4000-8000-000000000021","max_capacity":1},{"ticket_type_id":"40000000-0000-4000-8000-000000000022","max_capacity":1}]'
  )$$,
  'P2001', 'CAPACITY_FLOOR_VIOLATION',
  'a composite request reports a capacity-floor failure'
);
create function pg_temp.capture_composite_capacity_detail() returns jsonb language plpgsql as $$
declare captured text;
begin
  perform public.update_event_capacity_limits(
    '40000000-0000-4000-8000-000000000011', 3,
    '[{"ticket_type_id":"40000000-0000-4000-8000-000000000021","max_capacity":1},{"ticket_type_id":"40000000-0000-4000-8000-000000000022","max_capacity":1}]'
  );
  return null;
exception when sqlstate 'P2001' then
  get stacked diagnostics captured = pg_exception_detail;
  return captured::jsonb;
end;
$$;
select is(
  jsonb_array_length(pg_temp.capture_composite_capacity_detail() -> 'violations'),
  3,
  'the composite error reports the event and every invalid TicketType'
);
select is((select max_capacity from public.events where id = '40000000-0000-4000-8000-000000000011'), 6, 'a rejected composite request rolls back the event limit');
select is((select sum(max_capacity)::integer from public.ticket_types where event_id = '40000000-0000-4000-8000-000000000011'), 6, 'a rejected composite request rolls back every type limit');
select lives_ok(
  $$select public.update_event_capacity_limits(
    '40000000-0000-4000-8000-000000000011', 4,
    '[{"ticket_type_id":"40000000-0000-4000-8000-000000000021","max_capacity":2},{"ticket_type_id":"40000000-0000-4000-8000-000000000022","max_capacity":2}]'
  )$$,
  'a valid final allocation is applied atomically'
);

select * from finish();
rollback;
