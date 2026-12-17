import assert from "node:assert/strict";
import test from "node:test";
import { capacityUpdateStateFromError } from "./errors.ts";

test("parses valid P2001 persistence details into camelCase", () => {
  const state = capacityUpdateStateFromError({
    code: "P2001",
    details: JSON.stringify({
      violations: [{ limit: "event", requested_capacity: 2, sold_count: 3 }],
    }),
  });

  assert.deepEqual(state.violations, [
    { limit: "event", requestedCapacity: 2, soldCount: 3 },
  ]);
  assert.equal(state.status, "error");
});

test("uses a controlled fallback for malformed P2001 details", () => {
  const state = capacityUpdateStateFromError({
    code: "P2001",
    details: '{"violations":[{"limit":"event","sold_count":3}]}',
  });

  assert.deepEqual(state, {
    status: "error",
    message: "No fue posible guardar los límites de capacidad.",
    violations: [],
  });
});

test("never exposes unexpected provider failures", () => {
  const state = capacityUpdateStateFromError({
    code: "XX000",
    message: "provider secret",
    details: "raw database detail",
  });

  assert.equal(state.message, "No fue posible guardar los límites de capacidad.");
  assert.doesNotMatch(JSON.stringify(state), /provider secret|raw database detail/);
});
