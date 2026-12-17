---

description: "Dependency-ordered implementation tasks for sold-capacity floor rules"
---

# Tasks: Reglas de aforo mínimo vendido

**Input**: Design documents from `/specs/001-capacity-floor-rules/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`,
`contracts/capacity-limits.md`, `quickstart.md`

**Tests**: Required by the specification and constitution. In every user-story
phase, create the listed tests and confirm the new assertions fail before
implementing that story.

**Organization**: Tasks are grouped by user story. All three stories are P1;
their order follows the specification and places the cross-origin/concurrency
story after both limit-specific rules it coordinates.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel because it changes a different file and has no
  dependency on another incomplete task in the same phase.
- **[Story]**: Maps the task to US1, US2 or US3.
- Every task names the exact file it changes.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Expose repeatable commands for the unit, database and concurrency test
layers selected in the plan.

- [X] T001 Add `test:unit`, `test:db` and `test:capacity-concurrency` scripts matching `quickstart.md` to `package.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Establish the shared application contract, controlled error mapper,
zero-capacity domain and publication guard used by every story.

**⚠️ CRITICAL**: No user-story implementation begins until this phase is

complete.

- [X] T002 [P] Define the shared discriminated unions and initial state in `lib/capacity/types.ts`, citing the canonical constrained fields [CapacityViolation.limit, CapacityViolation.requestedCapacity, CapacityViolation.soldCount, CapacityViolation.ticketTypeId and CapacityViolation.ticketTypeName](./data-model.md#capacityviolation) plus [CapacityUpdateState.status, CapacityUpdateState.message and CapacityUpdateState.violations](./data-model.md#capacityupdatestate)
- [X] T003 [P] Add failing unit coverage for valid `P2001` JSON details, malformed details and unexpected provider failures in `lib/capacity/errors.test.mjs`
- [X] T004 Implement strict persistence `snake_case` to application `camelCase` parsing, controlled Spanish message formatting and generic fallback behavior in `lib/capacity/errors.ts`
- [X] T005 [P] Add failing pgTAP coverage for zero-capacity drafts, rejection of publication without a positively available `TicketType`, successful publication with positive availability, and preservation of `published` after the last available unit is sold in `supabase/tests/capacity_publication_guard_test.sql`
- [X] T006 Create `supabase/migrations/20261124120000_enforce_capacity_floor_rules.sql` without editing prior migrations; replace capacity checks and add the publication guard according to [Event.status and Event.max_capacity](./data-model.md#event) and [TicketType.max_capacity](./data-model.md#tickettype), preserving the existing RLS policies

**Checkpoint**: Shared types, error handling and the nonnegative-capacity schema
are ready; story work can begin.

---

## Phase 3: User Story 1 — Proteger el aforo global ya vendido (Priority: P1) 🎯 MVP

**Goal**: Reject an `Event` capacity below total consumed capacity, accept the
exact sold boundary and show the required controlled message.

**Independent Test**: With capacity 3 and three sold tickets, requesting 2 keeps
3 and displays the exact event message; with capacity 5 and three sold tickets,
requesting 3 or 4 succeeds subject to the existing allocation rule.

### Tests for User Story 1

- [X] T007 [P] [US1] Add failing pgTAP tests for below-sold rejection, equality, above-sold reduction, zero, allocation-rule preservation, SQLSTATE `P2001` and unchanged rows in `supabase/tests/capacity_event_floor_test.sql`
- [X] T008 [P] [US1] Add failing unit tests for the exact single-event message and controlled fallback in `lib/capacity/event-errors.test.mjs`
- [X] T009 [P] [US1] Add a failing organizer journey for rejected and accepted event-capacity reductions, persisted values and accessible inline feedback in `e2e/event-capacity-floor.spec.ts`

### Implementation for User Story 1

- [X] T010 [US1] Implement the explicit event sold-floor trigger and draft the private event validation path of `update_event_capacity_limits` with `P2001` detail in `supabase/migrations/20261124120000_enforce_capacity_floor_rules.sql`, using [Event.id, Event.owner_id and Event.max_capacity](./data-model.md#event) and consumption from [Registration.event_id and Registration.quantity](./data-model.md#registration); keep the partial RPC ungranted, unintegrated and outside the deployable interface until its complete contract is finished in T026
- [X] T011 [US1] Split event-capacity mutation from metadata editing, accept `eventId`/`maxCapacity`, use the existing authenticated direct update so the event trigger is independently demonstrable, map `P2001`, and return `CapacityUpdateState` from `app/organizador/actions.ts`; T027 later moves every capacity mutation to the completed RPC
- [X] T012 [US1] Create the route-local client form with `useActionState`, pending disablement and `role="alert"`/`aria-live` feedback for event capacity in `app/organizador/capacity-form.tsx`
- [X] T013 [US1] Keep the route a Server Component, pass event defaults into the capacity client island and allow zero where allocation permits in `app/organizador/page.tsx`

**Checkpoint**: US1 is independently demonstrable from the organizer panel and
direct database tests.

---

## Phase 4: User Story 2 — Proteger el cupo vendido por tipo de entrada (Priority: P1)

**Goal**: Reject a strict `TicketType` capacity below its own consumed quantity,
accept equality and identify the type in the organizer message.

**Independent Test**: With General 1/1 and VIP 2/2, requesting VIP 1 keeps VIP
at 2 and displays the exact VIP message; reducing VIP 5/2 to 2 or 3 succeeds.

### Tests for User Story 2

- [X] T014 [P] [US2] Add failing pgTAP tests for per-type rejection, equality, above-sold reduction, zero, special-character names, SQLSTATE `P2001` and unchanged rows in `supabase/tests/capacity_ticket_type_floor_test.sql`
- [X] T015 [P] [US2] Add failing unit tests for exact type messages, long/special-character names and type identity preservation in `lib/capacity/ticket-type-errors.test.mjs`
- [X] T016 [P] [US2] Add a failing organizer journey for rejected and accepted `TicketType` reductions, zero and accessible inline feedback in `e2e/ticket-type-capacity-floor.spec.ts`

### Implementation for User Story 2

- [X] T017 [US2] Replace the type-capacity trigger and extend `update_event_capacity_limits` to proposed type limits in `supabase/migrations/20261124120000_enforce_capacity_floor_rules.sql`, preserving [TicketType.id, TicketType.event_id and TicketType.name](./data-model.md#tickettype), enforcing [TicketType.max_capacity](./data-model.md#tickettype) and counting [Registration.ticket_type_id and Registration.quantity](./data-model.md#registration)
- [X] T018 [US2] Split type-capacity mutation from type-name editing, accept `ticketTypeId`/`maxCapacity`, use the existing authenticated direct update so the type trigger is independently demonstrable, map `P2001`, and return `CapacityUpdateState` from `app/organizador/actions.ts`; T027 later moves every capacity mutation to the completed RPC
- [X] T019 [US2] Extend the client island to render `TicketType` capacity forms and the exact single-type violation message in `app/organizador/capacity-form.tsx`
- [X] T020 [US2] Supply type identifiers, names, capacities and sold counts from the Server Component and replace the old `min="1"` edit control in `app/organizador/page.tsx`

**Checkpoint**: US2 is independently testable without changing event capacity.

---

## Phase 5: User Story 3 — Mantener la regla en cualquier origen y bajo concurrencia (Priority: P1)

**Goal**: Apply the same rules to panel, RPC and direct authorized DML; reject a
composite request atomically with every violation; serialize reductions against
registrations so only one competing operation commits.

**Independent Test**: Direct and RPC reductions produce the same business
result, a request with several invalid limits returns all of them and changes
none, and 100 event races plus 100 type races always finish with sold capacity
less than or equal to both limits.

### Tests for User Story 3

- [X] T021 [P] [US3] Add failing pgTAP contract tests for authenticated RPC access, unauthorized denial, direct-DML enforcement, multiple violations, final-state allocation and all-or-nothing rollback in `supabase/tests/capacity_limits_rpc_test.sql`
- [X] T022 [P] [US3] Add a failing two-session Node integration test with 100 event races and 100 type races, asserting exactly one competing operation succeeds and all final invariants hold, in `tests/database/capacity-concurrency.test.mjs`
- [X] T023 [P] [US3] Add failing unit tests for mapping and formatting several violations in one `CapacityUpdateState` without exposing provider text in `lib/capacity/composite-errors.test.mjs`
- [X] T024 [P] [US3] Add a failing organizer journey proving a composite rejection lists every invalid event/type limit and persists none of the proposed values in `e2e/composite-capacity-floor.spec.ts`

### Implementation for User Story 3

- [X] T025 [US3] Replace `enforce_registration_capacity` and `register_for_event` in `supabase/migrations/20261124120000_enforce_capacity_floor_rules.sql` so they lock type then event, check global and type limits, preserve P1001–P1006, retain [Registration.id, Registration.event_id, Registration.ticket_type_id and Registration.quantity](./data-model.md#registration), and preserve that [Ticket.status](./data-model.md#ticket) never participates in capacity consumption
- [X] T026 [US3] Complete deterministic UUID-ordered type locks, event lock, aggregate `P2001` details, final-state validation, atomic write ordering, invoker rights and authenticated-only execute grants for `update_event_capacity_limits` in `supabase/migrations/20261124120000_enforce_capacity_floor_rules.sql`; only now may the migration be deployed and the RPC exposed
- [X] T027 [US3] Add the composite `updateCapacityLimits` Server Action, route the individual capacity actions through the completed RPC, and map every structured violation into one controlled result in `app/organizador/actions.ts`
- [X] T028 [US3] Extend the composite capacity form in `app/organizador/capacity-form.tsx` to submit event and type limits together and render every returned violation in one accessible alert

**Checkpoint**: All three stories work through every authorized origin and under
the specified concurrency load.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Prove preservation of existing inventory semantics, document the
workflow and complete measurable validation.

- [X] T029 [P] Document the new capacity rules, RPC, zero boundary and test commands without loose SQL instructions in `README.md`
- [X] T030 [P] Add regression coverage proving `valid`, `used` and `revoked` [Ticket.status](./data-model.md#ticket) do not release capacity while reducing/deleting a [Registration.id and Registration.quantity](./data-model.md#registration) does, in `supabase/tests/capacity_release_regression_test.sql`
- [ ] T031 [P] Conduct SC-006 with at least five organizers and record anonymized comprehension outcomes for event, type and multi-violation messages in `specs/001-capacity-floor-rules/usability-results.md`
- [X] T032 Run `supabase db reset`, `supabase test db`, `npm run test:unit`, the capacity concurrency test, `npm run lint`, `npm run build`, all three focused Playwright specs and the existing lifecycle suite; record commands and outcomes in `specs/001-capacity-floor-rules/validation-results.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately.
- **Foundational (Phase 2)**: Depends on T001 and blocks all user stories.
- **US1 (Phase 3)**: Depends on Foundation and is the suggested MVP.
- **US2 (Phase 4)**: Semantically depends only on Foundation, but its edits to
  the shared migration, actions, form and page must be sequenced or coordinated
  with US1 in a single worktree.
- **US3 (Phase 5)**: Depends on US1 and US2 because it coordinates both floors
  and completes their composite/concurrent contract.
- **Polish (Phase 6)**: Depends on all selected stories; T032 runs last.

### User Story Dependency Graph

```text
Setup → Foundation → US1 ─┐
                     US2 ─┴→ US3 → Polish
```

- **US1**: Independently validates the global floor.
- **US2**: Independently validates the per-type floor.
- **US3**: Integrates both rules across origins and concurrent transactions.

### Within Each User Story

1. Write all listed tests and confirm their new assertions fail.
2. Implement database behavior before the Server Action boundary.
3. Implement the action before integrating its client form.
4. Re-run the story tests and stop at the checkpoint before continuing.

## Parallel Opportunities

- T002, T003 and T005 can run in parallel after T001.
- T007, T008 and T009 can run in parallel for US1.
- T014, T015 and T016 can run in parallel for US2.
- T021, T022, T023 and T024 can run in parallel for US3.
- T029, T030 and T031 can run in parallel after US3.
- US1 and US2 are behaviorally independent, but shared-file edits require
  separate branches or explicit coordination before merging.

## Parallel Example: User Story 1

```text
Task T007: pgTAP event-floor contract tests
Task T008: event-message unit tests
Task T009: organizer event-capacity Playwright journey
```

## Parallel Example: User Story 2

```text
Task T014: pgTAP TicketType-floor contract tests
Task T015: TicketType-message unit tests
Task T016: organizer TicketType-capacity Playwright journey
```

## Parallel Example: User Story 3

```text
Task T021: RPC/direct-DML pgTAP contract tests
Task T022: two-session 100-iteration concurrency tests
Task T023: composite-error unit tests
Task T024: composite organizer Playwright journey
```

## Implementation Strategy

### MVP First: User Story 1

1. Complete Setup and Foundation.
2. Complete T007–T013.
3. Run the US1 database, unit and Playwright tests.
4. Stop and demonstrate below-sold rejection plus exact-boundary acceptance.

### Incremental Delivery

1. **Foundation**: Shared types, provider-safe errors, zero domain and publish
   guard.
2. **US1**: Global `Event` floor and message — MVP.
3. **US2**: Strict `TicketType` floor and message.
4. **US3**: Composite atomicity, all origins and concurrency guarantees.
5. **Polish**: Inventory regression, documentation, usability evidence and full
   quickstart validation.

### Parallel Team Strategy

After Foundation, one contributor can prepare US1 tests while another prepares
US2 tests. Implementation commits touching the shared migration and organizer
files must then merge in story order. Once both floors land, a third contributor
can complete US3 concurrency and composite-contract work.

## Notes

- Applied migrations remain untouched; all SQL changes go into the one new
  migration named above.
- The database remains the source of truth; browser minima are usability hints.
- Expected business failures are returned as action state, not thrown.
- Check off tasks only after their story-specific tests pass.
