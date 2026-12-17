# Research: Reglas de aforo mínimo vendido

## Decision 1: Preserve the current definition of consumed capacity

**Decision**: Calcular el consumo global y por tipo con
`sum(registrations.quantity)`. No filtrar por `tickets.status`.

**Rationale**: Los triggers, el catálogo y el panel actuales usan las filas de
`registrations`. Un ticket `used` o `revoked` sigue ligado a su `Registration` y
no libera cupo; reducir o borrar esa inscripción sí lo libera. Esta es la regla
vigente que FR-010 y FR-011 ordenan conservar.

**Alternatives considered**: Contar filas de `tickets`, excluir `revoked` o
introducir un estado de cancelación. Todas reinterpretarían inventario y están
fuera de alcance.

## Decision 2: Keep triggers and add one composite RPC

**Decision**: Mantener triggers como defensa de toda escritura autorizada y
añadir `update_event_capacity_limits` para solicitudes con el aforo y cero o
múltiples cupos.

**Rationale**: Los triggers cubren DML directo y el panel, pero un trigger por
fila solo puede comunicar el primer fallo. Una función transaccional puede
bloquear el conjunto, calcular todas las infracciones, rechazar antes de escribir
y aplicar el estado final completo cuando sea válido.

**Alternatives considered**: Validar solo en TypeScript, que permite omitir la
regla fuera del panel; o usar únicamente triggers statement-level, que no ofrece
un contrato práctico para una operación que combine dos tablas.

## Decision 3: Use deterministic row locks in TicketType-to-Event order

**Decision**: Bloquear primero los `TicketType` afectados en UUID ascendente y
después el `Event`. El registro público y el trigger de `Registration` conservarán
el mismo orden tipo→evento; una edición exclusiva del evento toma solo su fila.

**Rationale**: El código vigente ya toma el tipo antes del evento en
`register_for_event` y un `UPDATE ticket_types` ya posee el lock de su fila antes
de ejecutar el trigger. Alinear la RPC evita introducir el ciclo inverso. Los
locks `FOR UPDATE` bloquean escritores/lockers competidores hasta el fin de la
transacción, por lo que la segunda operación vuelve a evaluar el total ya
confirmado. Véase la [documentación de locks de fila de PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html).

**Alternatives considered**: Evento→tipos, que puede chocar con un update de tipo
que ya retiene su fila; `SERIALIZABLE`, que exigiría reintentos en todos los
clientes; y locks de tabla, cuyo alcance sería innecesariamente global.

## Decision 4: Use a stable SQLSTATE plus JSON detail

**Decision**: Reservar un SQLSTATE estable de negocio para pisos de capacidad y
codificar en `DETAIL` un objeto JSON de persistencia con todas las infracciones.
La aplicación solo bifurca por `error.code`, valida el detalle y lo convierte a
tipos `camelCase`.

**Rationale**: Supabase documenta que las llamadas de base de datos, incluida
`rpc()`, devuelven `code`, `message`, `details` y `hint`, y recomienda usar el
código estable en lugar del texto. Esto permite mensajes controlados sin mostrar
errores crudos. Véase [Handling errors in Supabase JavaScript](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/api/handling-errors-in-supabase-js.mdx).

**Alternatives considered**: Comparar `error.message`, que es frágil y expone al
proveedor; devolver éxito HTTP con un error ambiguo; o definir un código distinto
por cada combinación, que no resuelve listas de infracciones.

## Decision 5: Keep the page server-rendered and isolate action state

**Decision**: `app/organizador/page.tsx` seguirá siendo Server Component. Solo el
wrapper de cada formulario de edición será cliente y usará `useActionState` para
mostrar resultado, pending y errores accesibles.

**Rationale**: Next.js 16 permite enviar un formulario a una Server Action sin
cliente, pero `useActionState` es el patrón documentado cuando se requiere estado
de validación visible. Los errores esperados deben retornarse como valores, no
lanzarse. Véanse [Forms](https://github.com/vercel/next.js/blob/v16.4.5/docs/01-app/02-guides/forms.mdx) y [Error Handling](https://github.com/vercel/next.js/blob/v16.4.5/docs/01-app/01-getting-started/10-error-handling.mdx).

**Alternatives considered**: Convertir toda la página en Client Component, que
amplía innecesariamente el bundle y la frontera cliente; o seguir lanzando el
error esperado, que solo produce una experiencia genérica.

## Decision 6: Allow zero without weakening publication integrity

**Decision**: Reemplazar los checks `> 0` por `>= 0`, aceptar cero cuando el
consumo y la asignación lo permiten, y cubrir que una transición a `published`
requiere al menos un tipo con disponibilidad positiva.

**Rationale**: La spec exige el límite cero con consumo cero, mientras la
constitución exige capacidad utilizable al publicar. Son compatibles si el piso
se evalúa junto con las demás restricciones vigentes.

**Alternatives considered**: Conservar `min=1`, que contradice el caso límite; o
permitir publicar sin disponibilidad, que falla el gate constitucional.

## Decision 7: Split invariant, concurrency and UI validation

**Decision**: Usar pgTAP para funciones/triggers/RLS, una prueba Node de dos
sesiones para 100 carreras por escenario y Playwright para mensajes y valores
visibles.

**Rationale**: Cada nivel prueba la garantía donde vive. Supabase incluye pgTAP
y ejecuta `supabase test db`; véase [Database Testing](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/database/testing.mdx).

**Alternatives considered**: Solo Playwright, que es lento y poco determinista
para 200 carreras; o solo pruebas SQL, que no demuestra el mensaje del panel.
