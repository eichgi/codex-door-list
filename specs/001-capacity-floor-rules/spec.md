# Feature Specification: Reglas de aforo mínimo vendido

**Feature Branch**: `[001-capacity-floor-rules]`

**Created**: 2026-11-24

**Status**: Draft

**Input**: User description: "Impedir que el aforo de un evento o el cupo de un tipo de entrada se reduzcan por debajo de las entradas ya vendidas, incluso fuera del panel y ante registros concurrentes, con mensajes claros en español."

## Clarifications

### Session 2026-11-24

- Q: ¿Qué entradas deben contar como “ya vendidas” al calcular el mínimo permitido? → A: Solo las entradas que actualmente consumen disponibilidad; dejan de contar cuando las reglas actuales liberan esa disponibilidad.
- Q: Si una sola operación cambia varios límites y solo uno resulta inválido, ¿deben rechazarse todos los cambios o aplicarse los que sí son válidos? → A: Se rechazan todos los cambios y se conservan todos los límites anteriores.
- Q: Cuando una operación contiene varios límites inválidos, ¿debe el mensaje informar todos los límites rechazados o solo el primero detectado? → A: Debe informar todos los límites inválidos con el valor solicitado y la cantidad vendida correspondiente.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Proteger el aforo global ya vendido (Priority: P1)

Como organizador, quiero que el aforo del evento nunca pueda quedar por debajo del total de entradas ya vendidas, para que la configuración publicada siga siendo coherente con los compromisos adquiridos con los asistentes.

**Why this priority**: El aforo es el límite global del evento. Permitir un valor menor que las ventas existentes genera una contradicción operativa que afecta a todos los tipos de entrada.

**Independent Test**: Se puede probar con un evento de aforo 3 y tres entradas vendidas, intentando establecer aforos de 2 y 3 y comprobando el resultado y el mensaje mostrado.

**Acceptance Scenarios**:

1. **Given** un evento con aforo 3 y 3 entradas vendidas en total, **When** el organizador intenta bajar el aforo a 2, **Then** el cambio se rechaza, el aforo permanece en 3 y ve el mensaje: "No se pudo reducir el aforo del evento a 2 porque ya se vendieron 3 entradas."
2. **Given** un evento con aforo 5 y 3 entradas vendidas en total, **When** el organizador baja el aforo a 3, **Then** el cambio se acepta y el aforo queda en 3.
3. **Given** un evento con aforo 5 y 3 entradas vendidas en total, **When** el organizador baja el aforo a 4, **Then** el cambio se acepta y el aforo queda en 4.

---

### User Story 2 - Proteger el cupo vendido por tipo de entrada (Priority: P1)

Como organizador, quiero que el cupo de cada tipo de entrada con límite configurado nunca pueda quedar por debajo de sus propias ventas, para evitar que un tipo de entrada quede sobrevendido por una edición posterior.

**Why this priority**: El límite del tipo de entrada es una restricción independiente del aforo global y debe conservar su integridad aunque el evento todavía tenga capacidad total disponible.

**Independent Test**: Se puede probar con General de cupo 1 y una venta, y VIP de cupo 2 y dos ventas, intentando reducir VIP a 1 y a 2 sin cambiar el aforo global.

**Acceptance Scenarios**:

1. **Given** un evento de aforo 3 con General de cupo 1 y 1 entrada vendida, y VIP de cupo 2 y 2 entradas vendidas, **When** el organizador intenta bajar el cupo de VIP a 1, **Then** el cambio se rechaza, el cupo de VIP permanece en 2 y ve el mensaje: "No se pudo reducir el cupo de VIP a 1 porque ya se vendieron 2 entradas de este tipo."
2. **Given** VIP con cupo 5 y 2 entradas VIP vendidas, **When** el organizador baja el cupo de VIP a 2, **Then** el cambio se acepta y el cupo de VIP queda en 2.
3. **Given** VIP con cupo 5 y 2 entradas VIP vendidas, **When** el organizador baja el cupo de VIP a 3, **Then** el cambio se acepta y el cupo de VIP queda en 3.

---

### User Story 3 - Mantener la regla en cualquier origen y bajo concurrencia (Priority: P1)

Como organizador, quiero que las mismas reglas se respeten sin importar desde dónde se solicite el cambio y mientras otras personas se registran, para que ningún orden de operaciones deje límites inferiores a las ventas confirmadas.

**Why this priority**: Una validación limitada a una pantalla o realizada con datos desactualizados permitiría recrear el problema mediante otros flujos o solicitudes simultáneas.

**Independent Test**: Se puede solicitar el mismo cambio desde cada flujo autorizado distinto del panel y ejecutar simultáneamente una reducción al límite actual y una venta que consumiría una unidad adicional; al terminar, se comprueba la relación entre ventas y límites.

**Acceptance Scenarios**:

1. **Given** un evento con aforo 3 y 3 entradas vendidas, **When** un cambio originado fuera de la pantalla del panel intenta establecer el aforo en 2, **Then** se rechaza con la misma regla y el aforo permanece en 3.
2. **Given** VIP con cupo 2 y 2 entradas VIP vendidas, **When** un cambio originado fuera de la pantalla del panel intenta establecer su cupo en 1, **Then** se rechaza con la misma regla y el cupo permanece en 2.
3. **Given** un evento con aforo 4 y 3 entradas vendidas, **When** ocurren al mismo tiempo una reducción del aforo a 3 y una venta adicional válida bajo las reglas actuales, **Then** solo puede consolidarse una de las dos operaciones: si se acepta la reducción, la venta no se confirma por falta de capacidad; si se confirma la venta, la reducción se rechaza indicando que ya se vendieron 4 entradas; el estado final nunca contiene 4 entradas vendidas con aforo 3.
4. **Given** VIP con cupo 3 y 2 entradas VIP vendidas, **When** ocurren al mismo tiempo una reducción del cupo VIP a 2 y una venta VIP adicional válida bajo las reglas actuales, **Then** solo puede consolidarse una de las dos operaciones: si se acepta la reducción, la venta VIP no se confirma por falta de cupo; si se confirma la venta, la reducción se rechaza indicando que ya se vendieron 3 entradas VIP; el estado final nunca contiene 3 entradas VIP vendidas con cupo 2.
5. **Given** un evento en borrador cuyos tipos tienen cero entradas disponibles, **When** el organizador intenta publicarlo, **Then** la publicación se rechaza y el evento permanece en borrador hasta que al menos un tipo tenga disponibilidad positiva.

### Edge Cases

- Reducir un límite a exactamente cero se acepta únicamente cuando se han vendido cero entradas que consuman ese límite.
- Mantener un límite sin cambios se acepta cuando es igual o superior a las entradas vendidas.
- El aforo global se compara con todas las entradas vendidas del evento, sin importar su tipo.
- El cupo de un `TicketType` se compara únicamente con las entradas vendidas de ese mismo tipo.
- Si una sola solicitud intenta cambiar el aforo del evento y uno o más cupos, todos los límites propuestos deben ser válidos; si alguno queda por debajo de sus ventas, no se aplica ninguno de los cambios incluidos en esa solicitud y el mensaje identifica cada límite inválido con su cantidad vendida.
- Los nombres de tipos de entrada con caracteres especiales o nombres largos se muestran de forma comprensible en el mensaje sin alterar su identidad.
- Los intentos repetidos o simultáneos no pueden producir temporal ni definitivamente un estado en el que las ventas superen el límite correspondiente.
- La disponibilidad global es `aforo del Event - entradas consumidas del Event`; la disponibilidad de un tipo es `cupo del TicketType - entradas consumidas de ese TicketType`.
- En el esquema actual todo `TicketType` tiene un `max_capacity` entero no nulo: al configurarlo, el organizador declara ese cupo como límite estricto; esta característica no introduce tipos ilimitados ni un valor centinela para representarlos.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST impedir que el aforo de un `Event` se establezca por debajo de la cantidad total de `Ticket` vendidos que consumen su aforo.
- **FR-002**: El sistema MUST permitir que el aforo de un `Event` se establezca en una cantidad exactamente igual al total de `Ticket` vendidos que consumen su aforo.
- **FR-003**: El sistema MUST impedir que el cupo configurado de un `TicketType` se establezca por debajo de la cantidad de `Ticket` vendidos de ese tipo.
- **FR-004**: El sistema MUST permitir que el cupo configurado de un `TicketType` se establezca en una cantidad exactamente igual a los `Ticket` vendidos de ese tipo.
- **FR-005**: Las reglas de reducción MUST aplicarse a todo origen autorizado de cambios de límites y no depender de que la solicitud provenga de la pantalla del panel.
- **FR-006**: La evaluación y consolidación de una reducción de límite MUST considerar cualquier venta concurrente de modo que, al finalizar las operaciones, las entradas vendidas nunca superen el aforo del `Event` ni el cupo configurado del `TicketType` correspondiente.
- **FR-007**: Cuando se rechace la reducción del aforo, el organizador MUST recibir un mensaje controlado en español que identifique el aforo del evento, el valor solicitado y la cantidad total de entradas ya vendidas.
- **FR-008**: Cuando se rechace la reducción del cupo de un tipo, el organizador MUST recibir un mensaje controlado en español que identifique el tipo de entrada, el valor solicitado y la cantidad de entradas ya vendidas de ese tipo.
- **FR-009**: Un cambio rechazado MUST conservar los límites vigentes antes del intento; si una solicitud incluye varios cambios y al menos uno es inválido, MUST conservar todos los valores previos incluidos en esa solicitud.
- **FR-010**: La funcionalidad MUST conservar sin cambios las reglas actuales para vender, emitir, cancelar, revocar o liberar entradas; esta característica solo añade restricciones a la reducción de límites.
- **FR-011**: Para determinar "entradas vendidas", el sistema MUST contar únicamente los `Ticket` que actualmente consumen disponibilidad según las reglas vigentes; un `Ticket` MUST dejar de contar cuando esas mismas reglas liberen la disponibilidad, sin introducir nuevos estados ni reinterpretar los existentes.
- **FR-012**: Los mensajes de rechazo MUST evitar mensajes crudos de proveedores y expresar el problema como una regla de negocio comprensible para el organizador.
- **FR-013**: Si una sola operación contiene varios límites inválidos, el sistema MUST informar todos ellos en la misma respuesta, identificando para cada uno el límite, el valor solicitado y la cantidad vendida correspondiente.
- **FR-014**: Una transición de un `Event` a `published` MUST rechazarse si ningún `TicketType` del evento tiene disponibilidad positiva; vender la última unidad después de publicar MUST NOT despublicar el evento ni cambiar la semántica vigente de venta.

### Authorized Change Origins

- El panel del organizador cambia uno o varios límites mediante una Server Action que usa la RPC compuesta `update_event_capacity_limits`; la RPC es una frontera interna/autenticada para sustituir las escrituras de capacidad del panel, no un nuevo canal público para asistentes.
- El DML autenticado directo que ya permiten RLS y los grants vigentes sigue autorizado y queda protegido por triggers, aunque solo la RPC compuesta puede devolver varias infracciones en una sola respuesta.
- `register_for_event` no modifica límites: es el origen público de nuevas `Registration` que compite con una reducción y debe coordinarse con ella para conservar los invariantes.
- No se añade otro endpoint HTTP ni otro canal de modificación de límites en esta característica.

### Key Entities *(include if feature involves data)*

- **Event**: Evento organizado; su aforo representa el límite global de entradas que pueden consumir capacidad y nunca puede ser menor que su cantidad total ya vendida.
- **TicketType**: Tipo de entrada disponible para un evento; en el esquema actual siempre tiene un cupo entero no nulo cuya configuración por el organizador lo declara como sublímite estricto para las entradas vendidas de ese tipo.
- **Ticket**: Entrada emitida a un asistente; cuenta como vendida para esta regla cuando el comportamiento vigente de inventario considera que consume disponibilidad.
- **Registration**: Inscripción de un asistente al evento; puede ocurrir al mismo tiempo que una edición de límites y no debe permitir que el estado resultante viole el aforo o el cupo correspondiente.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En el 100% de los intentos de establecer un aforo o cupo por debajo de sus ventas, el cambio se rechaza y los límites permanecen en un estado válido.
- **SC-002**: En el 100% de los intentos de establecer un aforo o cupo exactamente igual a sus ventas, el cambio se acepta cuando no existe otra restricción vigente que lo impida.
- **SC-003**: En 100 ejecuciones concurrentes de una reducción al límite consumido y una venta de la última unidad en disputa, el 100% termina sin que las entradas vendidas superen el límite correspondiente.
- **SC-004**: En pruebas con al menos un cambio desde el panel y uno desde cada otro origen autorizado, el 100% aplica las mismas reglas y conserva el mismo resultado de negocio.
- **SC-005**: El 100% de los rechazos muestra al organizador, en español y en una sola respuesta, cada límite que no se pudo reducir, su valor solicitado y cuántas entradas relevantes ya se vendieron.
- **SC-006**: En una prueba de comprensión con al menos 5 organizadores, todos pueden identificar a partir del mensaje, sin ayuda técnica, qué límite fue rechazado y cuál es el mínimo permitido por las ventas actuales.
- **SC-007**: En el 100% de los intentos de publicar sin ningún `TicketType` con disponibilidad positiva, la publicación se rechaza; en el 100% de las ventas de la última unidad posteriores a una publicación válida, el estado publicado se conserva.

## Assumptions

- Todos los `TicketType` actuales tienen un límite efectivo entero y no nulo; los tipos sin límite quedan fuera porque el esquema vigente no los representa.
- Los permisos existentes no cambian. El panel sustituye su escritura de capacidad por la RPC autenticada descrita arriba; el DML directo permitido por RLS se conserva y no se crea un canal público adicional.
- Los flujos y resultados actuales de venta permanecen fuera del alcance, salvo por la coordinación necesaria para impedir estados inválidos ante operaciones concurrentes.
