# Quickstart: Validación de pisos de capacidad

## Prerequisites

- Node.js compatible con Next.js 16 y dependencias instaladas con `npm install`.
- Supabase CLI y Docker disponibles para la base local.
- `.env.local` configurado para el proyecto local.
- Credenciales E2E descritas en `README.md` para la validación Playwright.

## Reset and static checks

```bash
supabase db reset
supabase test db
npm run test:unit
npm run lint
npm run build
```

Resultados esperados:

- Todas las migraciones, incluida la nueva, se aplican desde cero.
- Las pruebas pgTAP terminan en `Result: PASS`.
- Las pruebas unitarias del mapper y los mensajes terminan sin fallos.
- Lint y build no reportan errores.

## Concurrency validation

```bash
node --test tests/database/capacity-concurrency.test.mjs
```

La prueba crea datos aislados y ejecuta 100 carreras de cada clase:

1. Reducir el aforo global al consumo actual contra una inscripción adicional.
2. Reducir el cupo de un tipo al consumo actual contra una inscripción de ese
   tipo.

En cada iteración exactamente una operación consolida. El estado final siempre
cumple los invariantes descritos en [data-model.md](./data-model.md).

## Organizer UI validation

```bash
npm run test:e2e -- e2e/event-capacity-floor.spec.ts e2e/ticket-type-capacity-floor.spec.ts e2e/composite-capacity-floor.spec.ts
```

Resultados esperados:

| Escenario | Resultado |
|---|---|
| Aforo 3, tres vendidas, solicitar 2 | Se mantiene 3 y aparece el mensaje exacto de evento. |
| Aforo 5, tres vendidas, solicitar 3 | Se guarda 3. |
| VIP 2, dos vendidas, solicitar 1 | Se mantiene 2 y aparece el mensaje exacto con “VIP”. |
| VIP 5, dos vendidas, solicitar 2 | Se guarda 2. |
| Límite 0 y cero vendidas | Se acepta cuando asignación/publicación no imponen otra restricción. |
| Límite 0 con una vendida | Se rechaza y permanece el valor anterior. |
| Tipo con nombre largo o caracteres especiales | El nombre se muestra sin perder su identidad. |
| Aforo y varios cupos inválidos en una operación | No cambia ningún límite y la alerta enumera todas las infracciones. |

La alerta debe ser visible, estar anunciada por tecnología asistiva y no contener
texto crudo de Supabase.

## Composite RPC validation

Ejecutar las pruebas pgTAP de la RPC descrita en
[contracts/capacity-limits.md](./contracts/capacity-limits.md) con un evento y
dos tipos cuyas propuestas sean inválidas.

Resultados esperados:

- El error tiene SQLSTATE `P2001`.
- `details.violations` contiene evento y todos los tipos inválidos, con valor
  solicitado y vendido.
- Ningún límite cambia.
- El mismo intento con valores iguales a ventas se acepta si la regla de
  asignación global también se cumple.

## Regression check

```bash
npm run test:e2e
```

El ciclo existente de publicar, registrar, enviar entrada y registrar acceso
debe seguir pasando. Revocar o usar un `Ticket` no libera capacidad; reducir o
eliminar su `Registration` conserva la semántica previa.
