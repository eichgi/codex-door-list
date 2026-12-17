begin;
select plan(5);

insert into auth.users (id, email)
values ('50000000-0000-4000-8000-000000000001', 'release@example.com');
insert into public.events (id, owner_id, title, venue, starts_at, max_capacity)
values ('50000000-0000-4000-8000-000000000011', '50000000-0000-4000-8000-000000000001', 'Evento', 'Sede', now() + interval '7 days', 3);
insert into public.ticket_types (id, event_id, name, max_capacity)
values ('50000000-0000-4000-8000-000000000021', '50000000-0000-4000-8000-000000000011', 'General', 3);
insert into public.registrations (id, event_id, ticket_type_id, buyer_name, buyer_email, quantity) values
  ('50000000-0000-4000-8000-000000000031', '50000000-0000-4000-8000-000000000011', '50000000-0000-4000-8000-000000000021', 'Ana', 'ana-release@example.com', 1),
  ('50000000-0000-4000-8000-000000000032', '50000000-0000-4000-8000-000000000011', '50000000-0000-4000-8000-000000000021', 'Luis', 'luis-release@example.com', 1),
  ('50000000-0000-4000-8000-000000000033', '50000000-0000-4000-8000-000000000011', '50000000-0000-4000-8000-000000000021', 'Eva', 'eva-release@example.com', 1);

update public.tickets set status = 'used' where ticket_sale_id = '50000000-0000-4000-8000-000000000032';
update public.tickets set status = 'revoked' where ticket_sale_id = '50000000-0000-4000-8000-000000000033';
select is((select count(*)::integer from public.tickets where status = 'valid'), 1, 'the valid ticket remains stored');
select is((select count(*)::integer from public.tickets where status = 'used'), 1, 'the used ticket remains stored');
select is((select count(*)::integer from public.tickets where status = 'revoked'), 1, 'the revoked ticket remains stored');
select throws_ok(
  $$update public.ticket_types set max_capacity = 2 where id = '50000000-0000-4000-8000-000000000021'$$,
  'P2001', 'CAPACITY_FLOOR_VIOLATION',
  'ticket status changes do not release capacity'
);

delete from public.registrations where id = '50000000-0000-4000-8000-000000000033';
select lives_ok(
  $$update public.ticket_types set max_capacity = 2 where id = '50000000-0000-4000-8000-000000000021'$$,
  'deleting a Registration releases capacity'
);

select * from finish();
rollback;
