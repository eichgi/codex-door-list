import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";

const { Client } = pg;
const connectionString =
  process.env.SUPABASE_DB_URL ??
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const iterations = Number(process.env.CAPACITY_RACE_ITERATIONS ?? 100);
const ownerId = "60000000-0000-4000-8000-000000000001";

async function withClient(callback) {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await callback(client);
  } finally {
    await client.end();
  }
}

async function transaction(client, sql, parameters) {
  await client.query("begin");
  try {
    await client.query(sql, parameters);
    await client.query("commit");
    return { ok: true, code: null };
  } catch (error) {
    await client.query("rollback");
    return { ok: false, code: error.code };
  }
}

async function seedRace(client, eventCapacity, typeCapacity) {
  const eventId = randomUUID();
  const ticketTypeId = randomUUID();

  await client.query(
    `insert into public.events
      (id, owner_id, title, venue, starts_at, max_capacity)
     values ($1, $2, 'Carrera', 'Sede', now() + interval '7 days', $3)`,
    [eventId, ownerId, eventCapacity],
  );
  await client.query(
    `insert into public.ticket_types (id, event_id, name, max_capacity)
     values ($1, $2, 'General', $3)`,
    [ticketTypeId, eventId, typeCapacity],
  );
  await client.query(
    `insert into public.registrations
      (event_id, ticket_type_id, buyer_name, buyer_email, quantity)
     values ($1, $2, 'Inicial', $3, 1)`,
    [eventId, ticketTypeId, `${randomUUID()}@example.com`],
  );

  return { eventId, ticketTypeId };
}

async function assertInvariant(client, eventId, ticketTypeId) {
  const { rows } = await client.query(
    `select
       event_row.max_capacity as event_capacity,
       ticket_type.max_capacity as type_capacity,
       coalesce(sum(registration.quantity), 0)::integer as sold
     from public.events as event_row
     join public.ticket_types as ticket_type on ticket_type.id = $2
     left join public.registrations as registration
       on registration.event_id = event_row.id
     where event_row.id = $1
     group by event_row.max_capacity, ticket_type.max_capacity`,
    [eventId, ticketTypeId],
  );
  assert.ok(rows[0].sold <= rows[0].event_capacity);
  assert.ok(rows[0].sold <= rows[0].type_capacity);
}

test("serializes 100 event and 100 TicketType capacity races", async () => {
  await withClient(async (setup) => {
    await setup.query(
      `insert into auth.users (id, email)
       values ($1, 'capacity-races@example.com')
       on conflict (id) do nothing`,
      [ownerId],
    );

    const reducer = new Client({ connectionString });
    const registrar = new Client({ connectionString });
    await Promise.all([reducer.connect(), registrar.connect()]);

    try {
      for (let iteration = 0; iteration < iterations; iteration += 1) {
        const { eventId, ticketTypeId } = await seedRace(setup, 2, 2);
        const [reduction, registration] = await Promise.all([
          transaction(
            reducer,
            `select public.update_event_capacity_limits(
              $1, 1,
              jsonb_build_array(jsonb_build_object(
                'ticket_type_id', $2::uuid,
                'max_capacity', 1
              ))
            )`,
            [eventId, ticketTypeId],
          ),
          transaction(
            registrar,
            `insert into public.registrations
              (event_id, ticket_type_id, buyer_name, buyer_email, quantity)
             values ($1, $2, 'Competidor', $3, 1)`,
            [eventId, ticketTypeId, `${randomUUID()}@example.com`],
          ),
        ]);

        assert.equal(Number(reduction.ok) + Number(registration.ok), 1);
        assert.ok(
          reduction.ok || reduction.code === "P2001",
          `unexpected event-reduction code ${reduction.code}`,
        );
        assert.ok(
          registration.ok || registration.code === "P1006",
          `unexpected registration code ${registration.code}`,
        );
        await assertInvariant(setup, eventId, ticketTypeId);
        await setup.query("delete from public.events where id = $1", [eventId]);
      }

      for (let iteration = 0; iteration < iterations; iteration += 1) {
        const { eventId, ticketTypeId } = await seedRace(setup, 3, 2);
        const [reduction, registration] = await Promise.all([
          transaction(
            reducer,
            "update public.ticket_types set max_capacity = 1 where id = $1",
            [ticketTypeId],
          ),
          transaction(
            registrar,
            `insert into public.registrations
              (event_id, ticket_type_id, buyer_name, buyer_email, quantity)
             values ($1, $2, 'Competidor', $3, 1)`,
            [eventId, ticketTypeId, `${randomUUID()}@example.com`],
          ),
        ]);

        assert.equal(Number(reduction.ok) + Number(registration.ok), 1);
        assert.ok(
          reduction.ok || reduction.code === "P2001",
          `unexpected type-reduction code ${reduction.code}`,
        );
        assert.ok(
          registration.ok || registration.code === "P1006",
          `unexpected registration code ${registration.code}`,
        );
        await assertInvariant(setup, eventId, ticketTypeId);
        await setup.query("delete from public.events where id = $1", [eventId]);
      }
    } finally {
      await Promise.all([reducer.end(), registrar.end()]);
    }
  });
});
