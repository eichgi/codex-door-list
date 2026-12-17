# Resultados de validación

**Fecha**: 2026-12-17

| Comando | Resultado | Evidencia |
|---|---|---|
| `npm run test:unit` | PASS | 7 archivos/suites aprobados; incluye mapper y mensajes de capacidad. |
| `npx tsc --noEmit` | PASS | Sin errores de TypeScript. |
| `npm run lint` | PASS con advertencias preexistentes | 0 errores; 93 advertencias dentro de scripts no relacionados de `.agents/skills/impeccable/`. |
| `npm run build` | PASS | Next.js 16.4.3 compiló, verificó tipos y generó todas las rutas. |
| `npx supabase db reset` | PASS | Las 11 migraciones se aplicaron desde cero en un stack multi-proyecto aislado. |
| `npm run test:db` | PASS | 5 archivos pgTAP, 33 aserciones; incluye publicación, pisos, RPC y regresión de liberación. |
| `npm run test:capacity-concurrency` | PASS | 100 carreras de evento y 100 de tipo; exactamente una operación consolidó en cada carrera. |
| Playwright enfocado | PASS | Los tres specs de capacidad aprobaron en Chromium contra el stack local aislado. |
| Suite de ciclo de vida | PASS | Publicación, registro, entrega con `delivered@resend.dev`, visualización de entrada y control de acceso aprobaron. |

## Validación restante

1. Completar el estudio SC-006 descrito en `usability-results.md` con cinco
   personas organizadoras reales.
