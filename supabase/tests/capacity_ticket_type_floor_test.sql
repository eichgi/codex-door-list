begin;
select plan(7);

insert into auth.users (id, email)
values ('30000000-0000-4000-8000-000000000001', 'type-floor@example.com');
insert into public.events (id, owner_id, title, venue, starts_at, max_capacity)
values ('30000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-000000000001', 'Evento', 'Sede', now() + interval '7 days', 10);
insert into public.ticket_types (id, event_id, name, max_capacity)
values ('30000000-0000-4000-8000-000000000021', '30000000-0000-4000-8000-000000000011', 'VIP — Noche & Día 🎟️', 5);
insert into public.registrations (event_id, ticket_type_id, buyer_name, buyer_email, quantity)
values ('30000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-000000000021', 'Ana', 'ana-type-floor@example.com', 2);

select throws_ok(
  $$update public.ticket_types set max_capacity = 1 where id = '30000000-0000-4000-8000-000000000021'$$,
  'P2001', 'CAPACITY_FLOOR_VIOLATION',
  'TicketType capacity below its sold count is rejected'
);
select is((select max_capacity from public.ticket_types where id = '30000000-0000-4000-8000-000000000021'), 5, 'a rejected TicketType update leaves the row unchanged');
select lives_ok(
  $$update public.ticket_types set max_capacity = 2 where id = '30000000-0000-4000-8000-000000000021'$$,
  'TicketType capacity equal to sold count is accepted'
);
select lives_ok(
  $$update public.ticket_types set max_capacity = 3 where id = '30000000-0000-4000-8000-000000000021'$$,
  'TicketType capacity above sold count is accepted'
);
select throws_ok(
  $$update public.ticket_types set max_capacity = 0 where id = '30000000-0000-4000-8000-000000000021'$$,
  'P2001', 'CAPACITY_FLOOR_VIOLATION',
  'zero is rejected while that type has registrations'
);

create function pg_temp.capture_type_capacity_detail() returns text language plpgsql as $$
declare captured text;
begin
  update public.ticket_types set max_capacity = 1 where id = '30000000-0000-4000-8000-000000000021';
  return null;
exception when sqlstate 'P2001' then
  get stacked diagnostics captured = pg_exception_detail;
  return captured;
end;
$$;
select is((pg_temp.capture_type_capacity_detail()::jsonb #>> '{violations,0,ticket_type_name}'), 'VIP — Noche & Día 🎟️', 'structured details preserve special-character names');
select is((pg_temp.capture_type_capacity_detail()::jsonb #>> '{violations,0,ticket_type_id}'), '30000000-0000-4000-8000-000000000021', 'structured details preserve TicketType identity');

select * from finish();
rollback;
