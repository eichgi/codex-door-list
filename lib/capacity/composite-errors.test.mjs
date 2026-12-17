import assert from "node:assert/strict";
import test from "node:test";
import {
  capacityUpdateStateFromError,
  formatCapacityViolation,
} from "./errors.ts";

test("maps and formats every violation in a composite result", () => {
  const state = capacityUpdateStateFromError({
    code: "P2001",
    details: JSON.stringify({
      violations: [
        { limit: "event", requested_capacity: 2, sold_count: 3 },
        {
          limit: "ticket_type",
          ticket_type_id: "2811fd6c-cc1b-4985-a387-c46c3c3587d2",
          ticket_type_name: "General",
          requested_capacity: 1,
          sold_count: 2,
        },
      ],
    }),
  });

  assert.equal(state.status, "error");
  assert.equal(state.violations.length, 2);
  assert.equal(
    state.message,
    "No se pudieron guardar los límites porque algunos valores son menores que las entradas vendidas.",
  );
  assert.deepEqual(state.violations.map(formatCapacityViolation), [
    "No se pudo reducir el aforo del evento a 2 porque ya se vendieron 3 entradas.",
    "No se pudo reducir el cupo de General a 1 porque ya se vendieron 2 entradas de este tipo.",
  ]);
  assert.doesNotMatch(JSON.stringify(state), /CAPACITY_FLOOR_VIOLATION/);
});
