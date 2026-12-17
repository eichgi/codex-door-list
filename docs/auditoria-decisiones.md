# Auditoría de decisiones de producto implícitas

## Alcance

Esta auditoría no busca defectos técnicos. Busca comportamientos de producto que ya están fijados por la interfaz, el modelo de datos o las reglas de negocio, pero que no aparecen decididos de forma explícita en `PRODUCT.md` ni en la documentación principal.

No se repiten aquí decisiones que sí están declaradas, como el registro público sin sesión, una inscripción por correo y evento, la emisión de una entrada digital o el uso de Supabase y Resend. Cuando una capacidad explícita contiene una política adicional no documentada, se audita únicamente esa política adicional.

Cada hallazgo debería convertirse en una decisión consciente: confirmarlo y documentarlo, o sustituirlo por la alternativa elegida.

## 1. Todo evento publicado es también descubrible

**Dónde vive:** `app/page.tsx` y la función `get_public_event_catalog` de `supabase/migrations/20261117103000_add_public_event_catalog.sql`.

**Decisión tomada por el código:** publicar un evento lo incorpora automáticamente al catálogo público general. No existe una modalidad publicada pero no listada, accesible solo mediante enlace.

**Qué se asumió:** que toda persona organizadora desea máxima difusión y que “publicado” significa a la vez “registrable” y “promocionado en el catálogo de la plataforma”.

**Otra opción razonable:** separar `registrationStatus` de `visibility`, con eventos `public`, `unlisted` o `private`. Un evento no listado podría aceptar registros desde su URL sin aparecer en búsquedas.

## 2. El catálogo decide qué merece ser visible

**Dónde vive:** el filtrado de `app/page.tsx` y la consulta y orden de `get_public_event_catalog` en `supabase/migrations/20261117103000_add_public_event_catalog.sql`.

**Decisión tomada por el código:** el catálogo excluye eventos pasados y eventos sin disponibilidad, los ordena por fecha ascendente y solo permite buscar por nombre o sede mediante coincidencia parcial. Un evento agotado desaparece en lugar de mostrarse como agotado.

**Qué se asumió:** que el catálogo sirve únicamente para convertir disponibilidad inmediata y que no tiene valor conservar eventos agotados, mostrar demanda, permitir lista de espera ni facilitar exploración por otros criterios.

**Otra opción razonable:** mostrar los eventos agotados con ese estado, permitir una lista de espera y ofrecer filtros por fecha, categoría, ciudad o modalidad; el organizador también podría controlar el orden o la visibilidad.

## 3. La plataforma opera en una sola zona horaria

**Dónde vive:** `lib/dates.ts`, `lib/events/registration-is-open.ts`, `register_for_event` y las consultas públicas de `supabase/migrations/20261104110000_add_registration_error_codes.sql` y `supabase/migrations/20261117103000_add_public_event_catalog.sql`.

**Decisión tomada por el código:** todos los eventos se muestran y se evalúan con `America/Mexico_City`, sin almacenar una zona horaria por evento.

**Qué se asumió:** que todos los eventos y todas las personas operadoras están en Ciudad de México, o que esa hora es aceptable incluso para sedes de otras zonas.

**Otra opción razonable:** guardar `timeZone` en cada evento, mostrar la hora local de la sede y evaluar apertura, cierre y métricas con esa zona. Para un producto estrictamente local, la alternativa es declarar formalmente que solo admite la zona de Ciudad de México.

## 4. Un evento termina, a efectos de registro, al acabar su día calendario

**Dónde vive:** `registrationIsOpen` en `lib/events/registration-is-open.ts` y la comparación de fechas dentro de `register_for_event` en `supabase/migrations/20261104110000_add_registration_error_codes.sql`.

**Decisión tomada por el código:** el registro sigue abierto durante todo el día de inicio, incluso después de la hora indicada. El modelo no tiene hora de cierre de registro ni hora de finalización del evento.

**Qué se asumió:** que es deseable aceptar registros tardíos durante todo el día y que la hora concreta de inicio no debe cerrar la venta o inscripción.

**Otra opción razonable:** cerrar al comenzar el evento, permitir que cada organizador configure `registrationClosesAt`, o mantener el registro abierto hasta `endsAt` para admitir accesos tardíos de manera explícita.

## 5. Publicar no exige que el evento esté listo para recibir registros

**Dónde vive:** el selector de estado en `app/organizador/page.tsx`, `updateEvent` en `app/organizador/actions.ts` y el esquema de `events` en `supabase/migrations/20261031120000_create_events_and_ticket_types.sql`.

**Decisión tomada por el código:** un evento puede publicarse sin tipos de entrada, con datos mínimos y sin una comprobación de preparación. En ese caso su página pública existe, aunque el catálogo puede ocultarlo por falta de disponibilidad.

**Qué se asumió:** que el organizador entiende todas las precondiciones y que publicar antes de terminar la configuración es una situación aceptable.

**Otra opción razonable:** introducir una lista de preparación y permitir publicar solo cuando exista al menos un tipo de entrada con cupo, fecha válida y datos públicos completos. Otra opción es ofrecer una vista previa no pública antes de publicar.

## 6. El aforo se reparte en bolsas rígidas por tipo de entrada

**Dónde vive:** `events.max_capacity`, `ticket_types.max_capacity` y los triggers `enforce_ticket_type_capacity`, `enforce_event_capacity` y `enforce_registration_capacity` de las migraciones `20261031130000_add_event_capacity_and_ticket_sales.sql` y `20261104100000_rename_ticket_sales_to_registrations.sql`.

**Decisión tomada por el código:** cada tipo de entrada reserva una parte fija del aforo total. El cupo libre de un tipo no puede ser utilizado automáticamente por otro, y todo evento y tipo debe tener un límite entero positivo.

**Qué se asumió:** que las categorías representan inventarios separados y que la previsibilidad de cada bolsa importa más que aprovechar al máximo el aforo global.

**Otra opción razonable:** usar un único aforo compartido entre tipos, permitir tipos sin límite propio, o configurar reglas mixtas con reservas que se liberen en una fecha determinada.

## 7. La disponibilidad exacta es información pública

**Dónde vive:** `get_public_event_catalog`, `get_public_event_registration`, `app/page.tsx` y `app/eventos/[eventId]/registro/registration-form.tsx`.

**Decisión tomada por el código:** cualquier visitante conoce el número exacto de lugares restantes por tipo y el total disponible del evento.

**Qué se asumió:** que la transparencia de inventario ayuda a decidir y no expone información comercial sensible ni genera una percepción negativa cuando hay poca demanda.

**Otra opción razonable:** mostrar únicamente estados como “disponible”, “últimos lugares” y “agotado”, permitir que el organizador elija el nivel de transparencia o reservar los conteos exactos para el panel.

## 8. La inscripción pública es individual, pero la inscripción manual puede representar un grupo

**Dónde vive:** `register_for_event` fija `quantity = 1` en `supabase/migrations/20261104110000_add_registration_error_codes.sql`; el texto “Cada registro corresponde a una persona” vive en `app/eventos/[eventId]/registro/registration-form.tsx`; los formularios manuales de `app/organizador/page.tsx` permiten cualquier cantidad positiva.

**Decisión tomada por el código:** el canal público emite una inscripción individual, mientras que el organizador puede crear una inscripción con varias plazas bajo un solo nombre y correo.

**Qué se asumió:** que los grupos solo requieren intervención del organizador y que una persona de contacto puede representar varias plazas en la operación interna.

**Otra opción razonable:** admitir registro grupal público con los datos de cada asistente, mantener todas las inscripciones estrictamente individuales o modelar una reserva grupal que contenga varias entradas nominativas.

## 9. El correo es identidad en público, pero es opcional en operaciones manuales

**Dónde vive:** el formulario y API públicos en `app/eventos/[eventId]/registro/registration-form.tsx` y `app/api/eventos/[eventId]/inscripciones/route.ts`; los formularios del organizador en `app/organizador/page.tsx`; la columna nullable `buyer_email` en las migraciones de `registrations`.

**Decisión tomada por el código:** una persona no puede registrarse públicamente sin correo, pero el organizador sí puede crear una inscripción sin él. La búsqueda manual de acceso y el reenvío de entrada dependen del correo, por lo que las inscripciones sin correo tienen un recorrido operativo distinto.

**Qué se asumió:** que el correo es el mejor identificador y canal de entrega para autoservicio, pero que en taquilla o carga manual debe poder omitirse.

**Otra opción razonable:** exigir un canal de contacto en todos los casos, admitir teléfono u otro identificador, o diseñar explícitamente una entrada “sin contacto” con entrega e identificación alternativas.

## 10. Cualquier persona puede convertirse en organizadora

**Dónde vive:** `app/acceso/page.tsx` y `signUp` en `app/acceso/actions.ts`.

**Decisión tomada por el código:** el alta de cuentas de organizador está abierta desde la misma pantalla de acceso. No hay invitación, aprobación, organización empresarial, perfil ni verificación adicional más allá del mecanismo de correo de Supabase.

**Qué se asumió:** que el producto es autoservicio, que cualquier cuenta confirmada es confiable para publicar eventos y que no hace falta moderación ni incorporación asistida.

**Otra opción razonable:** alta solo por invitación, aprobación administrativa antes de publicar, organizaciones con miembros y roles, o un proceso de verificación para organizadores públicos.

## 11. Organizar eventos y controlar accesos es el mismo rol

**Dónde vive:** `components/organizer-shell.tsx`, `components/dashboard-header.tsx`, `lib/scan/data.ts`, `app/scan/actions.ts` y las políticas RLS sobre eventos, inscripciones y entradas.

**Decisión tomada por el código:** la misma cuenta propietaria crea y edita eventos, consulta datos personales, exporta asistentes, reenvía entradas y registra accesos. No existe un rol limitado para personal de puerta ni membresía compartida del evento.

**Qué se asumió:** que el organizador trabaja solo o puede compartir su propia cuenta con el personal operativo.

**Otra opción razonable:** modelar organizaciones y asignaciones por evento con roles como propietario, editor, analista y acceso. El personal de puerta podría ver únicamente los datos necesarios para el evento y turno asignados.

## 12. El control de acceso no está acotado a un evento ni a una ventana temporal

**Dónde vive:** `findDoorTicketsByEmail` en `lib/scan/data.ts` y `checkInTicket` en `app/scan/actions.ts`.

**Decisión tomada por el código:** la búsqueda recorre todos los eventos de la cuenta y el check-in acepta una entrada válida sin comprobar el evento seleccionado, su estado de publicación, su fecha o una ventana de acceso. Los resultados se ordenan por fecha y el operador elige.

**Qué se asumió:** que ver varios eventos a la vez es útil, que el operador verificará visualmente el evento correcto y que una entrada válida puede consumirse en cualquier momento.

**Otra opción razonable:** exigir que el operador seleccione primero un evento, limitar resultados y permisos a ese evento y definir una ventana configurable de check-in antes y después de su horario.

## 13. Un check-in exitoso es irreversible desde el producto

**Dónde vive:** los estados de `TicketStatus` en `lib/types.ts`, la actualización a `used` en `app/scan/actions.ts` y la presentación de estados en `app/scan/page.tsx` y `app/entradas/[code]/page.tsx`.

**Decisión tomada por el código:** al registrar acceso, la entrada pasa de `valid` a `used`. La interfaz no ofrece deshacer el check-in, registrar salida, permitir reingreso ni guardar quién y cuándo realizó la acción. El estado `revoked` existe, pero tampoco tiene un flujo visible de gestión.

**Qué se asumió:** que cada entrada concede un único ingreso, que los errores operativos se resolverán fuera del sistema y que no se necesita trazabilidad de acceso.

**Otra opción razonable:** guardar un historial de movimientos con operador y hora, permitir una reversión autorizada, configurar reingreso o modelar check-in y check-out por separado.

## 14. La URL de la entrada funciona como credencial y revela datos personales

**Dónde vive:** `get_public_ticket` en `supabase/migrations/20261101090000_issue_registration_tickets.sql`, `app/entradas/[code]/page.tsx` y el contenido generado en `lib/email/send-ticket-email.ts`.

**Decisión tomada por el código:** quien posee el código de 256 bits puede abrir la entrada sin autenticarse y ver nombre, correo, evento, sede, tipo y estado. El QR y el código son estables; reenviar vuelve a compartir la misma credencial.

**Qué se asumió:** que la entropía y el secreto del enlace bastan para proteger la entrada, y que mostrar el correo completo es útil y proporcional al riesgo de compartir o filtrar la URL.

**Otra opción razonable:** ocultar parcialmente el correo, separar el identificador de consulta del token de check-in, usar enlaces con caducidad o pedir una segunda comprobación para consultar datos personales. También podría mostrarse una versión mínima de la entrada al público y reservar los datos completos al personal autorizado.

## 15. Una entrada emitida refleja siempre los datos actuales, no una fotografía de compra

**Dónde vive:** `get_public_ticket` en `supabase/migrations/20261101090000_issue_registration_tickets.sql`, las acciones de edición en `app/organizador/actions.ts` y el reenvío en `app/dashboard/[eventId]/actions.ts`.

**Decisión tomada por el código:** la entrada consulta en vivo el nombre del asistente, el tipo de entrada, el título, la sede y la fecha del evento. Si el organizador edita esos datos después de emitirla, la misma URL y futuros reenvíos muestran la versión nueva.

**Qué se asumió:** que las correcciones deben propagarse automáticamente y que no es necesario conservar qué se prometió o confirmó en el momento del registro.

**Otra opción razonable:** guardar una instantánea inmutable en la entrada, versionar los cambios y avisar al asistente, o bloquear ciertos campos una vez existan inscripciones salvo mediante un flujo explícito de reprogramación.

## 16. Un fallo de correo no revierte la inscripción

**Dónde vive:** `app/api/eventos/[eventId]/inscripciones/route.ts` y el estado de éxito alternativo de `app/eventos/[eventId]/registro/registration-form.tsx`.

**Decisión tomada por el código:** la inscripción y la entrada se confirman antes de enviar el correo. Si Resend falla, se conserva el cupo y se entrega el enlace en pantalla; no se registra un estado persistente de entrega ni un reintento automático.

**Qué se asumió:** que reservar el lugar es más importante que garantizar el canal de entrega, que la persona guardará el enlace mostrado y que el organizador resolverá manualmente los fallos posteriores.

**Otra opción razonable:** persistir el estado de entrega y reintentar mediante una cola, pedir confirmación de correo antes de consumir cupo o mantener una reserva temporal hasta completar la entrega. No es necesario revertir la inscripción para mejorar este flujo: una outbox también conserva la prioridad actual y añade recuperación.

## 17. “Eliminar” significa borrado físico en cascada

**Dónde vive:** `deleteEvent`, `deleteTicketType` y `deleteRegistration` en `app/organizador/actions.ts`; los botones de `app/organizador/page.tsx`; las relaciones `on delete cascade` y las políticas de borrado en las migraciones iniciales.

**Decisión tomada por el código:** el organizador puede borrar eventos, tipos e inscripciones. Al borrar un evento se eliminan en cascada sus tipos, inscripciones y entradas; al borrar una inscripción desaparece también su entrada. Aunque el enum incluye `deleted`, la interfaz ejecuta un `DELETE` real y no solicita confirmación ni conserva auditoría.

**Qué se asumió:** que esos datos no tienen valor histórico, fiscal, analítico o de soporte una vez eliminados, y que el organizador comprende todas las consecuencias del botón.

**Otra opción razonable:** usar archivado o soft delete, impedir el borrado cuando ya hay entradas emitidas, ofrecer cancelación con notificación y conservar un registro auditable. El borrado físico podría reservarse a una política posterior de retención.

## 18. Publicar es reversible y cada republicación reinicia la historia visible de métricas

**Dónde vive:** el selector de estado de `app/organizador/page.tsx` y el trigger `set_event_published_at` de `supabase/migrations/20261107110000_track_event_publication.sql`.

**Decisión tomada por el código:** el organizador puede alternar entre borrador y publicado. Al volver a publicar, `published_at` se actualiza a la nueva fecha y la gráfica se describe como actividad “desde que se publicó el evento”.

**Qué se asumió:** que retirar y republicar equivale a un nuevo lanzamiento y que las métricas anteriores a ese instante dejan de ser relevantes en esa visualización.

**Otra opción razonable:** conservar la primera publicación, registrar todos los periodos de publicación o separar “pausar registros” de “despublicar”. Las métricas podrían permitir elegir entre toda la historia y la campaña actual.

## 19. El producto no modela precios, cobros ni cortesías

**Dónde vive:** el esquema de `ticket_types` y `registrations`, `lib/types.ts`, los formularios del organizador y el registro público.

**Decisión tomada por el código:** todos los tipos de entrada son equivalentes a registros gratuitos desde el punto de vista del sistema. No existen precio, moneda, impuestos, estado de pago, reembolso, código promocional ni una marca explícita de cortesía.

**Qué se asumió:** que Dool Fest gestiona aforo y acceso, pero no comercio, aunque algunos textos heredados del panel aún hablan de entradas “vendidas”.

**Otra opción razonable:** declarar formalmente el producto como exclusivo para eventos gratuitos y ajustar el vocabulario, integrar pagos, o permitir que los organizadores registren pagos externos y distingan venta, invitación y cortesía.

## Decisiones que conviene resolver primero

Por impacto y dificultad de cambiar más adelante, las primeras conversaciones deberían ser:

1. El modelo de identidad y permisos: alta abierta, propiedad individual y ausencia de roles.
2. El ciclo de vida y conservación: edición posterior, publicación reversible y borrado físico en cascada.
3. El modelo temporal: una única zona horaria, cierre al final del día y check-in sin ventana.
4. El modelo de inventario: bolsas rígidas por tipo, visibilidad pública del cupo y ausencia de precios.
5. La privacidad de la entrada: enlace como credencial y exposición de datos personales.

Resolverlas explícitamente permite que el resto —catálogo, métricas, entrega y operación de puerta— se diseñe sobre reglas estables en vez de seguir consolidando supuestos accidentales.
