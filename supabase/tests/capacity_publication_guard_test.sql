begin;
select plan(4);

insert into auth.users (id, email)
values ('10000000-0000-4000-8000-000000000001', 'publication@example.com');

insert into public.events (id, owner_id, title, venue, starts_at, max_capacity)
values
  ('10000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001', 'Cero', 'Sede', now() + interval '7 days', 0),
  ('10000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000001', 'Disponible', 'Sede', now() + interval '7 days', 1);

select is(
  (select max_capacity from public.events where id = '10000000-0000-4000-8000-000000000011'),
  0,
  'a draft event may have zero capacity'
);

select throws_ok(
  $$update public.events set status = 'published' where id = '10000000-0000-4000-8000-000000000011'$$,
  'P2003',
  'EVENT_REQUIRES_AVAILABLE_TICKET_TYPE',
  'publication requires a positively available TicketType'
);

insert into public.ticket_types (id, event_id, name, max_capacity)
values ('10000000-0000-4000-8000-000000000021', '10000000-0000-4000-8000-000000000012', 'General', 1);

select lives_ok(
  $$update public.events set status = 'published' where id = '10000000-0000-4000-8000-000000000012'$$,
  'publication succeeds with positive availability'
);

insert into public.registrations (event_id, ticket_type_id, buyer_name, buyer_email, quantity)
values ('10000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000021', 'Ana', 'ana-publication@example.com', 1);

select is(
  (select status::text from public.events where id = '10000000-0000-4000-8000-000000000012'),
  'published',
  'selling the last available unit does not unpublish the event'
);

select * from finish();
rollback;
