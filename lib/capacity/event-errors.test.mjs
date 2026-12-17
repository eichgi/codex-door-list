import assert from "node:assert/strict";
import test from "node:test";
import { capacityUpdateStateFromError } from "./errors.ts";

test("formats the exact single-event capacity message", () => {
  const state = capacityUpdateStateFromError({
    code: "P2001",
    details: JSON.stringify({
      violations: [{ limit: "event", requested_capacity: 2, sold_count: 3 }],
    }),
  });

  assert.equal(
    state.message,
    "No se pudo reducir el aforo del evento a 2 porque ya se vendieron 3 entradas.",
  );
});

test("falls back when an event violation has an invalid value", () => {
  const state = capacityUpdateStateFromError({
    code: "P2001",
    details: JSON.stringify({
      violations: [{ limit: "event", requested_capacity: -1, sold_count: 3 }],
    }),
  });

  assert.equal(state.message, "No fue posible guardar los límites de capacidad.");
});
