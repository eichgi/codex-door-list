# Contract: Capacity limit updates

## Database RPC

```sql
public.update_event_capacity_limits(
  p_event_id uuid,
  p_event_max_capacity integer default null,
  p_ticket_type_limits jsonb default '[]'::jsonb
) returns jsonb
```

Solo `authenticated` puede ejecutarla y actúa con derechos del invocador. RLS
determina si el organizador puede leer y modificar el `Event` y sus
`TicketType`.

La función se crea con su contrato completo en una sola migración desplegable.
Durante la implementación no se concede `EXECUTE` ni se integra la RPC con el
panel hasta que estén terminadas la validación global, la validación de todos
los tipos, la agregación de infracciones, la escritura atómica y las pruebas del
contrato.

`p_ticket_type_limits` contiene objetos de persistencia:

```json
[
  { "ticket_type_id": "uuid", "max_capacity": 2 }
]
```

Reglas del request:

- `null` en `p_event_max_capacity` significa “no cambiar el aforo”.
- Cada `ticket_type_id` aparece como máximo una vez y pertenece al evento.
- Todo límite propuesto es entero y `>= 0`.
- La función bloquea tipos por UUID ascendente y después el evento.
- Se evalúan el piso vendido y la asignación global contra el estado final.

Éxito:

```json
{
  "event_id": "uuid",
  "event_max_capacity": 3,
  "ticket_type_limits": [
    { "ticket_type_id": "uuid", "max_capacity": 2 }
  ]
}
```

Rechazo por piso vendido:

- SQLSTATE estable: `P2001`.
- `message` interno constante: `CAPACITY_FLOOR_VIOLATION`.
- `detail` contiene JSON de persistencia:

```json
{
  "violations": [
    {
      "limit": "event",
      "requested_capacity": 2,
      "sold_count": 3
    },
    {
      "limit": "ticket_type",
      "ticket_type_id": "uuid",
      "ticket_type_name": "VIP",
      "requested_capacity": 1,
      "sold_count": 2
    }
  ]
}
```

La presencia de una infracción implica cero escrituras. Las reglas distintas al
piso vendido —por ejemplo, cupos asignados mayores que el aforo— usan su código
de negocio controlado y también revierten el conjunto.

## Direct DML contract

Los triggers de `events`, `ticket_types` y `registrations` aplican los mismos
pisos a todo DML permitido por RLS. Una escritura de una sola fila usa el mismo
SQLSTATE `P2001` y el mismo detalle, con una sola infracción. Esto mantiene la
regla aunque el origen no use el panel ni la RPC compuesta.

`register_for_event` conserva sus códigos P1001–P1006 y su respuesta actual. Su
implementación añade la comprobación global bajo los mismos locks, pero una
falta de cupo sigue comunicándose como `P1006` para no cambiar el contrato
público de registro.

## Application boundary

Los campos que entran a las Server Actions son `camelCase`:

- `eventId`
- `maxCapacity`
- `ticketTypeId`

Las acciones convierten explícitamente esos campos a parámetros de persistencia
`p_event_id`, `p_event_max_capacity` y `p_ticket_type_limits`.

Resultado compartido:

```ts
type CapacityUpdateState =
  | { status: "idle"; message: ""; violations: [] }
  | { status: "success"; message: string; violations: [] }
  | {
      status: "error";
      message: string;
      violations: CapacityViolation[];
    };
```

El mapper solo interpreta `P2001` y un `details` válido. Cualquier otro fallo se
registra del lado servidor y se convierte al mensaje genérico controlado. Nunca
se imprime `error.message`, `error.details` ni `error.hint` directamente.

## Spanish messages

Una infracción de evento:

> No se pudo reducir el aforo del evento a {requestedCapacity} porque ya se
> vendieron {soldCount} entradas.

Una infracción de tipo:

> No se pudo reducir el cupo de {ticketTypeName} a {requestedCapacity} porque ya
> se vendieron {soldCount} entradas de este tipo.

Con varias infracciones, `message` introduce el rechazo y `violations` se
renderiza completo como lista en la misma región `role="alert"`/`aria-live`.
El panel incluye una operación compuesta que puede enviar el aforo y varios
cupos en una sola solicitud; así, el organizador puede recibir y ver todas las
infracciones del contrato, no solo consumir el resultado desde pruebas o código
interno.
