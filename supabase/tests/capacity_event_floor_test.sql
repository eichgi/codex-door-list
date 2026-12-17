begin;
select plan(7);

insert into auth.users (id, email)
values ('20000000-0000-4000-8000-000000000001', 'event-floor@example.com');

insert into public.events (id, owner_id, title, venue, starts_at, max_capacity)
values ('20000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000001', 'Evento', 'Sede', now() + interval '7 days', 5);
insert into public.ticket_types (id, event_id, name, max_capacity)
values ('20000000-0000-4000-8000-000000000021', '20000000-0000-4000-8000-000000000011', 'General', 5);
insert into public.registrations (event_id, ticket_type_id, buyer_name, buyer_email, quantity)
values ('20000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000021', 'Ana', 'ana-event-floor@example.com', 3);

select throws_ok(
  $$update public.events set max_capacity = 2 where id = '20000000-0000-4000-8000-000000000011'$$,
  'P2001', 'CAPACITY_FLOOR_VIOLATION',
  'event capacity below sold count is rejected with P2001'
);
select is((select max_capacity from public.events where id = '20000000-0000-4000-8000-000000000011'), 5, 'a rejected event update leaves the row unchanged');

update public.ticket_types set max_capacity = 3 where id = '20000000-0000-4000-8000-000000000021';
select lives_ok(
  $$update public.events set max_capacity = 3 where id = '20000000-0000-4000-8000-000000000011'$$,
  'event capacity equal to sold count is accepted'
);
select is((select max_capacity from public.events where id = '20000000-0000-4000-8000-000000000011'), 3, 'the equality boundary persists');

update public.events set max_capacity = 5 where id = '20000000-0000-4000-8000-000000000011';
update public.ticket_types set max_capacity = 4 where id = '20000000-0000-4000-8000-000000000021';
select lives_ok(
  $$update public.events set max_capacity = 4 where id = '20000000-0000-4000-8000-000000000011'$$,
  'event capacity above sold count is accepted'
);
select throws_ok(
  $$update public.events set max_capacity = 0 where id = '20000000-0000-4000-8000-000000000011'$$,
  'P2001', 'CAPACITY_FLOOR_VIOLATION',
  'zero is rejected while registrations consume capacity'
);
select throws_ok(
  $$update public.events set max_capacity = 3 where id = '20000000-0000-4000-8000-000000000011'$$,
  'P2002', 'ALLOCATED_CAPACITY_EXCEEDS_EVENT_LIMIT',
  'the existing allocation rule remains enforced'
);

select * from finish();
rollback;
