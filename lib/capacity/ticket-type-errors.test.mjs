import assert from "node:assert/strict";
import test from "node:test";
import { capacityUpdateStateFromError } from "./errors.ts";

test("formats the exact single-ticket-type capacity message", () => {
  const state = capacityUpdateStateFromError({
    code: "P2001",
    details: JSON.stringify({
      violations: [{
        limit: "ticket_type",
        ticket_type_id: "3c5f772b-3347-4e70-8cde-75ab8d7d7315",
        ticket_type_name: "VIP",
        requested_capacity: 1,
        sold_count: 2,
      }],
    }),
  });

  assert.equal(
    state.message,
    "No se pudo reducir el cupo de VIP a 1 porque ya se vendieron 2 entradas de este tipo.",
  );
});

test("preserves a long ticket type identity with special characters", () => {
  const ticketTypeName = "VIP — Noche & Día 🎟️ / Acceso preferente";
  const state = capacityUpdateStateFromError({
    code: "P2001",
    details: JSON.stringify({
      violations: [{
        limit: "ticket_type",
        ticket_type_id: "61ba75ae-e5e4-4ecf-962d-7ff70fc88b65",
        ticket_type_name: ticketTypeName,
        requested_capacity: 7,
        sold_count: 8,
      }],
    }),
  });

  assert.equal(state.violations[0].ticketTypeName, ticketTypeName);
  assert.equal(
    state.violations[0].ticketTypeId,
    "61ba75ae-e5e4-4ecf-962d-7ff70fc88b65",
  );
  assert.match(state.message, new RegExp(ticketTypeName));
});
