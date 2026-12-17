# Data Model: Reglas de aforo mínimo vendido

No se añaden tablas ni columnas. La migración cambia restricciones, funciones,
triggers y una interfaz RPC sobre las entidades existentes.

## Event

Campos relevantes:

- `id: uuid`
- `owner_id: uuid`
- `status: event_status`
- `max_capacity: integer`, nuevo dominio efectivo `>= 0`

Valores derivados:

- `event_sold_count = sum(registrations.quantity where event_id = Event.id)`
- `allocated_capacity = sum(ticket_types.max_capacity where event_id = Event.id)`
- `event_available_capacity = max_capacity - event_sold_count`

Invariantes:

- `event_sold_count <= max_capacity`
- `allocated_capacity <= max_capacity` (regla existente que se conserva)
- Un cambio a `published` requiere al menos un `TicketType` con
  `ticket_type_available_capacity > 0`.
- La igualdad `event_sold_count = max_capacity` es válida.
- Cero es válido en borrador cuando ventas y asignación también permiten cero.

## TicketType

Campos relevantes:

- `id: uuid`
- `event_id: uuid -> events.id`
- `name: text`
- `max_capacity: integer`, nuevo dominio efectivo `>= 0`

Valor derivado:

- `ticket_type_sold_count = sum(registrations.quantity where ticket_type_id = TicketType.id)`
- `ticket_type_available_capacity = max_capacity - ticket_type_sold_count`

Invariantes:

- Al configurar `max_capacity`, el organizador declara el cupo como sublímite
  estricto.
- `ticket_type_sold_count <= max_capacity`.
- La igualdad es válida.
- Cero es válido cuando `ticket_type_sold_count = 0` y las demás reglas del evento lo
  permiten.
- El esquema vigente no representa cupos ilimitados: `max_capacity` es entero,
  no nulo y siempre es un sublímite estricto.

## Registration

Campos relevantes:

- `id: uuid`
- `event_id: uuid -> events.id`
- `ticket_type_id: uuid -> ticket_types.id`
- `quantity: integer > 0`

Semántica de consumo:

- Toda fila consume `quantity` unidades tanto del `Event` como de su
  `TicketType`.
- Insertar o aumentar `quantity` consume capacidad.
- Reducir `quantity` o borrar la `Registration` libera la diferencia vigente.
- El estado del `Ticket` emitido no cambia este cálculo.

## Ticket

Campo relevante:

- `status: valid | used | revoked`

`Ticket.status` no participa en el cálculo de capacidad. En especial, revocar
una entrada no libera su unidad mientras exista la `Registration`.

## CapacityViolation

Representación de aplicación compartida por Server Action y UI:

```text
CapacityViolation
├── limit: "event" | "ticketType"
├── requestedCapacity: integer >= 0
├── soldCount: integer >= 0
├── ticketTypeId?: uuid
└── ticketTypeName?: string
```

La persistencia serializa el detalle equivalente en `snake_case`; el mapper de
`lib/capacity/errors.ts` valida y convierte explícitamente a `camelCase`.

## CapacityUpdateState

```text
idle    -> { status: "idle", message: "", violations: [] }
success -> { status: "success", message, violations: [] }
error   -> { status: "error", message, violations: CapacityViolation[] }
```

El mensaje simple usa exactamente el texto de la spec. Con varias infracciones,
la UI muestra una introducción y una lista que conserva nombre, valor solicitado
y total vendido para cada límite.

## State transitions

### Limit update

1. Adquirir locks del conjunto afectado.
2. Calcular consumo desde `registrations` en la misma transacción.
3. Construir todas las infracciones contra los valores propuestos.
4. Si existe alguna, no escribir y devolver/lanzar un único resultado
   estructurado.
5. Si no existe, aplicar el estado final respetando también la asignación global.

### Concurrent registration and reduction

- Si la reducción consolida primero, la nueva `Registration` observa el límite
  reducido y falla por falta de capacidad.
- Si la inscripción consolida primero, la reducción observa el nuevo
  `event_sold_count` o `ticket_type_sold_count` correspondiente y falla.
- No existe transición válida hacia `event_sold_count > Event.max_capacity` ni
  hacia `ticket_type_sold_count > TicketType.max_capacity`.
