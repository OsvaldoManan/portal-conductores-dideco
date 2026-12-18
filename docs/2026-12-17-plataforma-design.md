# Plataforma Portal de Conductores DIDECO · Diseño

Ilustre Municipalidad de Rengo · Dirección de Desarrollo Comunitario
17 de diciembre de 2026

## Para qué

Pasar del prototipo (lienzo de diseño, hoja maestra y formatos en Word) a una plataforma que funcione para el piloto de la etapa 2: que cada uso de un vehículo de DIDECO quede asociado a una persona, un destino y un motivo, con registro disponible para la Dirección de Control, el Concejo y una eventual fiscalización (DL 799, Oficio Circular CGR 35.593).

## Objetivos

- Que la coordinación de DIDECO administre la flota desde el escritorio.
- Que cada conductor opere desde su teléfono con su cuenta @munirengo.cl.
- Que cualquier funcionario pida un vehículo con un formulario.
- Que los documentos oficiales salgan redactados solos según las reglas, listos para firmar.
- Que el cierre de mes (bitácoras, memorándums a DAF, horas extras) no requiera copiar datos a mano.

## No es objetivo (por ahora)

- Seguimiento GPS o mapa en tiempo real.
- Firma electrónica avanzada: los documentos se imprimen y se firman como hoy.
- Otras direcciones municipales (etapa 4).
- Aplicación nativa de tienda: la app del conductor es una página web que se abre en el teléfono.

## Lo que haría fracasar el proyecto aunque funcione

- Que el conductor tarde más registrando en el teléfono que hoy en papel.
- Que un documento salga con datos incorrectos y alguien lo firme sin revisarlo: todo documento queda como **borrador** hasta que la coordinación lo marca revisado.
- Que la información quede en la cuenta personal de alguien: todo vive en una carpeta de Drive de la unidad.

## Restricciones

- Google Workspace municipal con dominio @munirengo.cl. Sin servidores ni licencias adicionales (opción A de la propuesta al Concejo).
- Límites de Apps Script: 6 minutos por ejecución, cuotas diarias de correo. Para una flota de 11 vehículos y 5 a 10 conductores no es un problema.
- Datos pendientes (marcas, licencias, vencimientos, topes) se muestran como "Por registrar" y no bloquean el uso.
- Criterios por validar con Recursos Humanos (nocturnas desde las 21:00, descanso de 10 horas) quedan como parámetros editables en la pestaña Umbrales.

## Enfoques considerados

1. **Google Sheets + Apps Script con una aplicación web (HtmlService).** Elegido. La hoja maestra es la base de datos, una sola aplicación web sirve a los tres perfiles, los documentos se generan en Google Docs desde plantillas editables. Sin costo, sin servidor, inicio de sesión con la cuenta institucional.
2. Google Forms + AppSheet. Más rápido de armar, pero AppSheet requiere licencia según la edición de Workspace y ofrece poco control sobre las reglas y los documentos.
3. Aplicación web propia (opción B). Mayor control, pero requiere hospedaje, contrato según Ley 19.886 y plazos que no calzan con el piloto.

La Municipalidad confirmó que usa Google Workspace y eligió el enfoque 1.

## Cómo funciona

### Piezas

- **Planilla "Portal DIDECO · Datos"**: una pestaña por entidad. La crea el instalador a partir de la hoja maestra.
- **Proyecto Apps Script** ligado a esa planilla, publicado como aplicación web:
  ejecuta como el dueño de la planilla (cuenta de la unidad), acceso solo para usuarios de @munirengo.cl.
- **Carpeta de Drive "Portal DIDECO"** con subcarpetas Plantillas, Documentos (por mes), Fotos (por vehículo).
- **Activadores de tiempo** para las reglas programadas.

### Perfiles

Se definen en la pestaña Usuarios (correo, nombre, perfil, unidad).

- **Coordinación**: todo el portal de escritorio, aprueba, asigna, revisa documentos, configura.
- **Conductor**: app móvil.
- **Solicitante**: cualquier correo @munirengo.cl que no esté en Usuarios ve solo el formulario de solicitud y el estado de sus solicitudes.
- **Dirección** (Director DIDECO): como coordinación, en solo lectura, más el visto bueno de las solicitudes marcadas por la regla 14.

### Pestañas de datos

Flota, Conductores, Usuarios, Calendarizacion, Solicitudes, Viajes, Jornadas, Mantenciones, Ordenes_trabajo, Fotos, Materiales, Documentos, Feriados, Umbrales, Registro (auditoría: fecha, usuario, acción, detalle).
Las columnas de Flota, Conductores, Calendarizacion y Umbrales siguen la hoja maestra. Las alertas que en la hoja maestra son fórmulas se calculan en el código, para que nadie las rompa al editar.

### Portal de coordinación (escritorio)

1. **Inicio**: alertas del día (vencimientos, mantenciones, horas extras sobre umbral, solicitudes pendientes, solicitudes con menos de 48 h).
2. **Calendario**: semana con la calendarización fija más las salidas aprobadas, por conductor y bloque (mañana, tarde, especial).
3. **Solicitudes**: bandeja; al abrir una muestra avisos (capacidad, anticipación, conductor con descanso insuficiente, horas extras, vehículo bloqueado) y permite asignar vehículo y conductor, aprobar o rechazar con motivo.
4. **Flota**: ficha por vehículo con vencimientos, kilometraje, avance de mantención, fotos semanales, órdenes de trabajo y viajes.
5. **Conductores**: licencia, vehículo habitual, horas del mes, materiales entregados.
6. **Viajes y jornadas**: registros del mes, con corrección por coordinación (queda en Registro).
7. **Mantención**: plan por kilometraje y tiempo, órdenes de trabajo con estados (Por cotizar, Orden de compra emitida, En taller, Cerrada).
8. **Horas extras**: por conductor, diurnas y nocturnas, usadas, comprometidas y tope.
9. **Documentos**: borradores generados, con estado Borrador / Revisado / Firmado y enlace al Google Doc.
10. **Configuración**: umbrales, feriados, usuarios.

### App del conductor (teléfono)

1. **Hoy**: viajes asignados del día y bloque de calendarización.
2. **Jornada**: marcar entrada, colación y salida.
3. **Viaje**: iniciar (kilometraje de salida), cerrar (hora, kilometraje de llegada, novedades; una novedad mecánica abre una orden de trabajo).
4. **Vehículo**: fotos semanales (frente, costados, odómetro) y estado de la ficha.
5. **Mi mes**: viajes y horas del mes.

### Formulario de solicitud

Unidad, motivo, destino, fuera de la comuna (sí/no), fecha, hora de salida y regreso, pasajeros y acompañantes. Al enviar, el solicitante ve inmediatamente si su solicitud quedó marcada (menos de 48 h) y recibe un correo de confirmación.

### Reglas (de la pestaña Reglas de la hoja maestra)

Al aprobar una solicitud:
- Regla 1, día hábil dentro de jornada: Solicitud de salida e informe diario.
- Regla 2, lunes a viernes con regreso después de las 18:00: Permiso de circulación desde 18:01.
- Regla 3, viernes desde 14:31, sábado, domingo o festivo: Permiso de circulación de fin de semana.
- Regla 4, destino fuera de la comuna: Solicitud de cometido.
  Una salida puede activar más de una regla (por ejemplo 3 y 4).

Al recibir una solicitud: reglas 8 (horas extras), 14 (anticipación o sin conductor libre), 15 (descanso y duración).
Al cerrar un viaje: reglas 5 (línea de bitácora), 12 (orden de trabajo por novedad), 13 (mantención al 90 %).
Programadas: regla 9 diaria a las 07:00, regla 10 los lunes a las 08:00, reglas 6, 7 y 11 el primer día hábil del mes.

### Horas extras

La jornada ordinaria, el inicio de las nocturnas (21:00) y el descanso mínimo son parámetros en Umbrales. Minutos trabajados fuera de la jornada ordinaria en día hábil cuentan como diurnos hasta la hora nocturna y nocturnos desde ella; sábados, domingos y festivos cuentan completos como nocturnos. Los topes por conductor se registran en Conductores.

### Documentos

El instalador crea en Drive una plantilla de Google Docs por formato, con los textos y logos de los borradores oficiales y marcadores {{así}}. La Municipalidad puede editar las plantillas libremente sin tocar código. Cada documento generado se guarda como copia en Documentos/AAAA-MM y se registra en la pestaña Documentos. Los números de permiso, memorándum y decreto se dejan en blanco: se asignan al firmar.

### Correos

Desde la cuenta dueña del proyecto: confirmación al solicitante, aviso de aprobación o rechazo, aviso al conductor asignado, calendarización semanal, alertas diarias a coordinación.

## Decisiones tomadas por mí (para revisar)

- Una sola aplicación web para los tres perfiles, con vistas según el correo.
- Alertas calculadas en código y no con fórmulas en la planilla.
- Plantillas creadas por el instalador, no subidas a mano.
- Todo documento nace como borrador; nada se envía a DAF sin revisión de coordinación.
- El módulo de mapa (06 Notificación) queda como enlace a Google Maps del destino, no como mapa propio.
- Jornada ordinaria por defecto 08:30–17:30 lunes a jueves y 08:30–16:30 viernes, editable en Umbrales (confirmar con Recursos Humanos).

## Lo que queda a quien construye

Organización de archivos del proyecto Apps Script, estilos visuales (siguiendo el lienzo: Public Sans, colores institucionales), validaciones de formulario, pruebas de la lógica de reglas y cálculo de horas.

## Qué necesita la Municipalidad para instalarlo

Una cuenta @munirengo.cl dueña (idealmente de la unidad, no personal), permiso de informática para publicar una aplicación web de Apps Script dentro del dominio, y completar los datos pendientes de la hoja maestra.
