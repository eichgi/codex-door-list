# Dool Fest

Panel para organizadores con autenticación de Supabase, CRUD de eventos, tipos de entrada y ventas.

## Configuración

1. Copia `.env.example` como `.env.local` y configura la URL y la Publishable Key de tu proyecto de Supabase.
2. Aplica, en orden, todas las migraciones de `supabase/migrations/` a tu proyecto de Supabase.
3. En Supabase Auth, habilita el proveedor de correo y configura la URL de redirección de tu entorno si usas confirmación de correo.

La migración aplica RLS: una persona autenticada sólo puede consultar y modificar sus propios eventos, sus tipos de entrada y sus ventas.

La suma de aforos de los tipos de entrada no puede superar el aforo del evento. Esta regla se aplica en la interfaz y mediante triggers en PostgreSQL, incluso ante solicitudes simultáneas. Tampoco se permiten ventas que excedan el aforo de su tipo de entrada.

El aforo de un evento y el cupo estricto de cada tipo de entrada nunca pueden quedar por debajo de la suma vigente de `registrations.quantity`. El límite exacto vendido sí es válido y el valor cero se permite cuando no hay entradas consumiéndolo. Un evento solo puede pasar a `published` si al menos un tipo conserva disponibilidad positiva; vender la última unidad después de publicarlo no cambia su estado.

El panel guarda el aforo y todos los cupos mediante la RPC autenticada `update_event_capacity_limits`. La operación valida el estado final completo, bloquea los tipos en orden UUID y después el evento, y revierte todos los cambios si algún límite es inválido. Los triggers conservan la misma defensa para DML directo autorizado. Un rechazo por piso vendido usa SQLSTATE `P2001` y un detalle JSON estructurado, que la aplicación transforma en mensajes controlados en español.

Cada evento publicado y vigente tiene una página pública en `/eventos/{id}/registro`. El registro no requiere sesión, acepta eventos durante todo el día de su fecha y vuelve a validar tanto la vigencia como el cupo dentro de una transacción antes de guardar los datos del asistente. Un mismo correo solo puede registrarse una vez por evento, aunque seleccione otro tipo de entrada.

Cada registro confirmado emite una única entrada con estado `valid`, `used` o `revoked`. Su página se encuentra en `/entradas/{codigo}` y solo puede consultarse con el código aleatorio completo de 256 bits; no existe un catálogo público de entradas.

Al confirmar un registro, la entrada también se envía al correo del asistente mediante Resend. El mensaje incluye los datos del evento, el código y el QR embebido. Configura `RESEND_API_KEY` y `RESEND_FROM_EMAIL`; el remitente debe pertenecer a un dominio verificado en Resend.

## Tests end-to-end

La prueba de Playwright recorre el flujo real de publicación, registro, entrega de la entrada y control de acceso. Usa una cuenta de organizador ya confirmada y un buzón de pruebas que pueda recibir correo. Configura `E2E_ORGANIZER_EMAIL`, `E2E_ORGANIZER_PASSWORD` y `E2E_ATTENDEE_EMAIL`, además de las variables de Supabase y Resend, y ejecuta:

```bash
npx playwright install chromium
npm run test:e2e
```

Por defecto Playwright levanta la aplicación local en `http://127.0.0.1:3000`. Para probar un despliegue existente, define `E2E_BASE_URL`; en ese caso no se inicia un servidor local. La prueba elimina el evento que crea al finalizar.

## Validación de capacidad

Con Docker activo, reconstruye la base local y ejecuta las capas de contrato, unidad y concurrencia:

```bash
npx supabase db reset
npm run test:db
npm run test:unit
npm run test:capacity-concurrency
```

La prueba de concurrencia usa por defecto la base local en `127.0.0.1:54322`; define `SUPABASE_DB_URL` para otra base aislada. Ejecuta 100 carreras de reducción contra inscripción para el aforo global y otras 100 para el cupo de tipo.

Los recorridos enfocados del panel requieren `E2E_ORGANIZER_EMAIL` y `E2E_ORGANIZER_PASSWORD`:

```bash
npm run test:e2e -- e2e/event-capacity-floor.spec.ts e2e/ticket-type-capacity-floor.spec.ts e2e/composite-capacity-floor.spec.ts
```

No ejecutes SQL suelto para instalar esta funcionalidad: el cambio completo vive en la migración versionada `supabase/migrations/20261124120000_enforce_capacity_floor_rules.sql`.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
