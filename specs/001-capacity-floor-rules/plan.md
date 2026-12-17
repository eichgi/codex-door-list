# Implementation Plan: Reglas de aforo mínimo vendido

**Branch**: `001-capacity-floor-rules` | **Date**: 2026-11-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-capacity-floor-rules/spec.md`

## Summary

Impedir en PostgreSQL que el aforo de un `Event` o el cupo estricto de un
`TicketType` queden por debajo de la suma vigente de `registrations.quantity`,
incluidas carreras con nuevas inscripciones. La implementación conservará los
triggers actuales como defensa para todo DML autorizado, los reemplazará desde
una migración nueva por versiones con errores estructurados y añadirá una RPC
atómica para validar solicitudes que cambien varios límites y devolver todas
sus infracciones. El panel seguirá siendo un Server Component y delegará solo
el estado interactivo de los formularios a pequeñas islas cliente con
`useActionState`.

## Technical Context

**Language/Version**: TypeScript 5, SQL/PL/pgSQL, Next.js 16.4.3, React 19.3

**Primary Dependencies**: Next.js App Router, `@supabase/supabase-js` 2.118,
`@supabase/ssr` 0.12.7, Tailwind CSS 4; Resend 6.37 permanece sin cambios

**Storage**: PostgreSQL administrado por Supabase, Auth y RLS

**Testing**: pgTAP mediante `supabase test db`, Node integration tests for
two-session concurrency, Playwright 1.64.1, ESLint y `next build`

**Target Platform**: Aplicación web Next.js desplegable en Node/Vercel,
navegadores modernos y PostgreSQL de Supabase

**Project Type**: Aplicación web full-stack con Server Actions y RPC de base de
datos

**Performance Goals**: Serializar únicamente las mutaciones que compiten por el
mismo `Event`/`TicketType`; completar 100 carreras por escenario sin un estado
final sobrevendido

**Constraints**: Mensajes visibles en español; código y tipos en inglés;
persistencia en `snake_case` y aplicación en `camelCase`; ninguna migración
existente se modifica; Server Components por defecto; ningún mensaje crudo de
Supabase llega a la UI; se conserva la semántica vigente de liberación

**Scale/Scope**: Una migración nueva; triggers y cuatro funciones SQL vigentes;
una RPC de límites compuestos; acciones y formularios del panel del
organizador; tipos/mapeadores compartidos; pruebas de base de datos,
concurrencia y UI

## Current Criteria Assessment

| Estado | Criterios de la spec | Evidencia y tratamiento |
|---|---|---|
| Ya se cumplen | FR-003, FR-004 | `ticket_types_capacity_guard` ya suma `registrations.quantity`, rechaza solo `< registered` y se ejecuta fuera de la UI. Se conserva la regla y se cambia únicamente su contrato de error. |
| Ya se cumplen | FR-010, FR-011 | La disponibilidad vigente cuenta toda `Registration` por `quantity`; `Ticket.status` (`valid`, `used`, `revoked`) no altera el consumo. Reducir o borrar la `Registration` libera capacidad según el comportamiento actual. |
| Cambian | FR-001, FR-002 | El aforo global está protegido indirectamente por `ventas por tipo ≤ cupos asignados ≤ aforo`. El trigger de `Event` pasará a comprobar también las ventas globales de forma explícita, sin eliminar la regla previa de cupos asignados. |
| Cambian | FR-005, FR-006 | Los triggers y `register_for_event` ya serializan por tipo. Se hará explícita la comprobación global y se aplicará el mismo orden de locks a DML directo, RPC y registro público. |
| Cambian | FR-007, FR-008, FR-012 | Los errores SQL actuales están en español pero son crudos e incompletos; las Server Actions los sustituyen por mensajes genéricos. Se introducirán código estable, detalle estructurado, mapeo compartido y feedback inline controlado. |
| Cambia | FR-009 | Una sentencia SQL ya revierte completa, pero no existe una operación compuesta de aplicación. La nueva RPC validará primero todo el conjunto y no escribirá nada si existe una infracción. |
| Nuevo | FR-013 | No existe agregación de infracciones: los triggers por fila abortan en la primera. La RPC construirá y comunicará la lista completa en una sola respuesta. |
| Nuevo | FR-014 | Al admitir cero se hace explícito el guard de publicación: la transición a `published` requiere al menos un `TicketType` con disponibilidad positiva; agotar después la última unidad no despublica el evento. |

Los escenarios P1 de `TicketType` ya tienen el núcleo de enforcement; los de
`Event` cambian de una garantía transitiva a una comprobación explícita; los
escenarios de origen externo se amplían al contrato RPC; y los casos compuestos
con varias infracciones son nuevos. Para los resultados medibles: SC-001 y
SC-002 cambian para cubrir ambos niveles y el feedback; SC-003 cambia de una
garantía no medida a 100 carreras verificadas; SC-004 cambia al añadir pruebas
por cada origen autorizado; SC-005/SC-006 son nuevos en la experiencia del
organizador; y SC-007 es nuevo para publicación. El caso límite de cero también
es nuevo porque hoy lo bloquean el HTML, la Server Action y los checks SQL.

El diseño cambia las restricciones `max_capacity > 0` a `max_capacity >= 0`
para cubrir el caso límite de cero. FR-014 conserva la obligación de disponer
de al menos un `TicketType` con capacidad positiva disponible al publicar, sin
reinterpretar el consumo.

Los orígenes autorizados quedan cerrados a: panel del organizador mediante
Server Action/RPC compuesta, DML autenticado que ya permiten RLS y grants, y
`register_for_event` como origen público de consumo concurrente (no como editor
de límites). La RPC reemplaza la escritura de capacidad del panel y no añade un
endpoint público.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

- **Specification-first — PASS**: la spec define pisos globales y por tipo,
  igualdad, cero, atomicidad, concurrencia, consumo, publicación y mensajes.
- **Capacity semantics — PASS**: `Registration.quantity` es la fuente vigente
  de consumo; el aforo de `Event` es global y cada `TicketType.max_capacity` es
  un sublímite estricto configurado. La disponibilidad se define como límite
  menos consumo global o por tipo. SC-001 a SC-005 y SC-007 son cuantitativos.
- **Schema history — PASS**: todas las sustituciones de funciones, triggers,
  checks y grants se entregarán en una migración nueva bajo
  `supabase/migrations/`; no se editará ninguna aplicada.
- **RLS/least privilege — PASS**: no se crean tablas expuestas. La RPC será
  invoker-rights, solo ejecutable por `authenticated`, y las políticas RLS
  existentes seguirán limitando las filas al propietario.
- **Publication capacity — PASS**: al permitir cero, las pruebas cubrirán que
  una transición a `published` requiere al menos un tipo con disponibilidad
  positiva. Vender la última unidad después de publicar no reinterpreta ni
  revoca la publicación.
- **Time, attendee identity and public identifiers — NOT IN SCOPE**: no se
  modifican campos temporales, identidad, expiración, QR, acceso ni revocación.
- **Traceability/testing — PASS**: los contratos enlazan FR-001..FR-014 con
  pgTAP, una prueba concurrente de 100 iteraciones y Playwright.

**Post-design re-check**: PASS. `research.md`, `data-model.md`, los contratos y
`quickstart.md` mantienen una sola definición de consumo, una frontera
transaccional, errores controlados y una migración exclusivamente aditiva en el
historial. No se requieren excepciones constitucionales.

## Project Structure

### Documentation (this feature)

```text
specs/001-capacity-floor-rules/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── capacity-limits.md
└── tasks.md                 # Se generará con $speckit-tasks
```

### Source Code (repository root)

```text
app/
└── organizador/
    ├── actions.ts
    ├── page.tsx             # Server Component
    └── capacity-form.tsx    # Isla cliente local a la ruta

lib/
├── capacity/
│   ├── errors.ts
│   └── types.ts
├── provider-errors.ts
└── types.ts

supabase/
├── migrations/
│   └── <timestamp>_enforce_capacity_floor_rules.sql
└── tests/
    ├── capacity_publication_guard_test.sql
    ├── capacity_event_floor_test.sql
    ├── capacity_ticket_type_floor_test.sql
    ├── capacity_limits_rpc_test.sql
    └── capacity_release_regression_test.sql

tests/
└── database/
    └── capacity-concurrency.test.mjs

e2e/
├── event-capacity-floor.spec.ts
├── ticket-type-capacity-floor.spec.ts
└── composite-capacity-floor.spec.ts
```

**Structure Decision**: Se conserva el único proyecto Next.js. La defensa
universal vive en PostgreSQL; los tipos y mapeadores reutilizables viven en
`lib/capacity/`; la única UI cliente queda junto a `/organizador` porque no se
comparte con otra ruta. Las pruebas de invariantes viven con Supabase, la carrera
multisesión en `tests/database/` y la experiencia visible en `e2e/`.

## Implementation Sequence

1. Añadir una migración que permita cero, sustituya los triggers de capacidad,
   actualice `register_for_event`, añada la RPC compuesta y mantenga RLS/grants.
2. Normalizar el orden de locks: `TicketType` en orden UUID ascendente y después
   `Event`; una edición solo de `Event` bloquea únicamente ese evento. Validar
   ventas después de adquirir los locks y antes de cualquier escritura.
3. Mantener la regla existente `sum(ticket_types.max_capacity) <=
   events.max_capacity`; en la RPC evaluar el estado final completo para evitar
   rechazos por estados intermedios.
4. Definir en `lib/capacity/` el resultado discriminado y el mapeo exclusivo de
   SQLSTATE/detalle persistente a campos `camelCase` y mensajes españoles.
5. Separar en el panel la edición de límites de la edición de metadatos. Las
   historias de límite individual pueden demostrar primero la defensa universal
   mediante DML autenticado; antes del despliegue final, terminar y conceder la
   RPC completa, dirigir a ella toda mutación de límites y adaptar las Server Actions para devolver
   fallos esperados como estado, revalidar solo tras éxito y registrar los
   fallos inesperados sin exponerlos.
6. Mantener `page.tsx` como Server Component y extraer solo los formularios que
   necesitan `useActionState`, estado pendiente y una región `aria-live`,
   incluida la operación compuesta que enumera todas las infracciones.
7. Añadir pruebas de límites, cero, igualdad, rollback compuesto, origen DML,
   publicación, mensajes y las dos carreras de 100 iteraciones.

## Complexity Tracking

No hay violaciones constitucionales que justificar.
