# Plataforma Portal DIDECO · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicación web de Google Apps Script, ligada a una planilla de Google Sheets, que implementa el portal de coordinación, la app del conductor, el formulario de solicitud, las 15 reglas y la generación de documentos oficiales.

**Architecture:** Lógica pura (reglas, horas, alertas) en `Logica.gs` sin servicios de Google, probada fuera de Google con JavaScriptCore (`osascript -l JavaScript`). Una capa `Datos.gs` lee y escribe pestañas como listas de objetos. `Api.gs` expone funciones a `google.script.run` verificando el perfil del usuario. Interfaz en HtmlService: una página, tres vistas según perfil.

**Tech Stack:** Google Apps Script (V8), SpreadsheetApp, DriveApp, DocumentApp, MailApp, HtmlService. Sin bibliotecas externas. Fuente Public Sans.

**Spec:** `docs/2026-12-17-plataforma-design.md`

## Global Constraints

- Zona horaria `America/Santiago`, fechas `dd-MM-yyyy`, horas `HH:mm`.
- Aplicación web: `executeAs: USER_DEPLOYING`, `access: DOMAIN`.
- Todo texto de interfaz en español de Chile, sin anglicismos.
- Datos pendientes se muestran como "Por registrar"; nunca bloquean.
- Todo documento nace en estado `Borrador`.
- Toda escritura deja una fila en la pestaña `Registro`.
- Umbrales por defecto exactamente como la hoja maestra: tope 0.8, descanso 10 h, salida máx. 10 h, intervalo 10000 km / 6 meses, aviso 0.9, anticipación 2 días; nocturnas desde 21:00; jornada 08:30–17:30 lun–jue, 08:30–16:30 vie.

## Review Focus

1. Salida que cruza la medianoche o regreso anterior a la salida: rechazar al recibir con mensaje claro.
2. Feriado en día hábil: cuenta como fin de semana para regla 3 y horas nocturnas.
3. Vehículo sin vencimientos registrados: no bloquea asignación, muestra "Registrar vencimientos".
4. Correo que no está en Usuarios: solo ve el formulario y sus propias solicitudes; cualquier llamada a funciones de coordinación falla con "Sin permiso".
5. Kilometraje de llegada menor que el de salida: rechazar el cierre del viaje.

---

### Task 1: Lógica pura y pruebas

**Files:** Create `apps-script/Logica.gs`, `tests/logica.test.js`, `tests/correr.sh`

**Produces:**
- `aMinutos(hhmm: string) -> number`, `aHora(min: number) -> string`
- `esFeriadoOFinde(fecha: Date, feriados: string[] /* 'yyyy-MM-dd' */) -> boolean`
- `reglasAlAprobar(sol: {fecha: Date, salida: 'HH:mm', regreso: 'HH:mm', fueraComuna: boolean}, feriados) -> number[]` (subconjunto de 1,2,3,4)
- `avisosSolicitud(sol, ctx: {hoy: Date, capacidad: number|null, umbrales, horasConductor?, ultimaSalidaConductor?: Date, vehiculoBloqueado?: boolean}) -> {codigo, texto, regla}[]`
- `validarSolicitud(sol) -> string|null` (mensaje de error)
- `horasExtras(jornada: {fecha: Date, entrada, salida, colacionMin}, umbrales, feriados) -> {diurnasMin, nocturnasMin}`
- `estadoMantencion(v: {kmActual, kmUltima, fechaUltima: Date}, umbrales, hoy) -> {avance, proximaKm, meses, estado}` estados: `Vencida por kilometraje`, `Vencida por tiempo`, `Programar esta semana`, `Al día`
- `estadoVencimientos(v: {revision, soap, permiso: Date|null}, hoy) -> {estado, bloquea: boolean, detalle}` (30 días = alerta, vencido = bloquea)
- `estadoHoras(c: {usadas, comprometidas, tope}, umbral) -> 'Supera el tope'|'Sobre el umbral'|'Dentro del tope'|'Por registrar'`
- `validarCierreViaje(kmSalida, kmLlegada) -> string|null`

- [ ] Pruebas (todas en `tests/logica.test.js`):
  - martes 10:00–13:00 dentro → `[1]`; jueves 15:00–19:00 → `[1,2]`; viernes 15:00–23:00 → `[3]`; sábado → `[3]`; miércoles feriado → `[3]`; viernes 09:00–13:00 Rancagua → `[1,4]`.
  - avisos: 1 día de anticipación → código `anticipacion`; 17 pasajeros+2 en capacidad 4 → `capacidad`; duración 14.5 h → `duracion`; horas (31+2.5)/40 → `horas` con umbral 0.8; vehículo bloqueado → `vencimientos`.
  - validar: regreso ≤ salida → error.
  - horas: martes 08:30–19:30 col 60 → diurnas 120, nocturnas 0; martes 08:30–22:00 → diurnas 210, nocturnas 60; sábado 09:00–13:00 → nocturnas 240.
  - mantención: 96410/90120 → avance 0.629 y `Al día` si < 6 meses; 112870/103900 hace 6 meses → `Vencida por tiempo`; avance ≥ 0.9 → `Programar esta semana`.
  - vencimientos: todos null → `Registrar vencimientos`, no bloquea; uno vencido → bloquea.
  - cierre: llegada < salida → error.
- [ ] Ejecutar `tests/correr.sh`: falla. Implementar. Ejecutar: todas pasan.

### Task 2: Esquema, datos y registro

**Files:** Create `apps-script/Config.gs`, `apps-script/Datos.gs`, `apps-script/appsscript.json`

**Produces:** `ESQUEMA: {[tabla]: string[]}` (columnas por pestaña), `leer(tabla) -> Object[]`, `agregar(tabla, obj) -> obj` (asigna `id` con prefijo de la tabla: S-, V-, J-, OT-, D-, F-, M-), `actualizar(tabla, id, cambios) -> obj`, `registrar(accion, detalle)`, `umbrales() -> Object`, `feriados() -> string[]`, `usuarioActual() -> {correo, nombre, perfil}`.

- [ ] Verificación: revisión manual (sin entorno Google); la Task 7 la prueba instalada.

### Task 3: Instalador con datos de la hoja maestra

**Files:** Create `apps-script/Instalar.gs`, `apps-script/Plantillas.gs`

**Produces:** `instalar()` (menú "Portal DIDECO › Instalar"): crea pestañas de `ESQUEMA` con encabezados, carga Flota (11 patentes), Conductores (5), Calendarizacion (36 bloques), Umbrales, Feriados 2027 de Chile, crea carpeta Drive con Plantillas/Documentos/Fotos, crea las 7 plantillas Docs con marcadores `{{campo}}`, instala activadores. Idempotente: no duplica si ya existe.

### Task 4: Documentos y correos

**Files:** Create `apps-script/Documentos.gs`, `apps-script/Correo.gs`

**Produces:** `generarDocumento(tipo: 'salida'|'permiso'|'permiso_finde'|'cometido'|'bitacora'|'memo_bitacoras'|'memo_horas', datos: Object) -> {id, url}`; `documentosAlAprobar(sol) -> {id,url}[]`; `avisar(para, asunto, cuerpoHtml)`.

### Task 5: API con control de perfiles

**Files:** Create `apps-script/Api.gs`, `apps-script/Programadas.gs`

**Produces (google.script.run):** `api_inicio()`, `api_solicitudes()`, `api_crearSolicitud(f)`, `api_misSolicitudes()`, `api_resolverSolicitud(id, {estado, patente, conductor, motivoRechazo})`, `api_flota()`, `api_actualizarVehiculo(patente, cambios)`, `api_conductores()`, `api_calendario(lunesIso)`, `api_viajes(mes)`, `api_mantencion()`, `api_actualizarOT(id, cambios)`, `api_horas(mes)`, `api_documentos()`, `api_marcarDocumento(id, estado)`, `api_config()`, `api_guardarConfig(c)`; conductor: `api_hoy()`, `api_marcarJornada(tipo)`, `api_iniciarViaje(idSol, km)`, `api_cerrarViaje(idViaje, {km, novedad, mecanica})`, `api_subirFoto(patente, angulo, base64)`. Programadas: `diaria()` (regla 9, 13), `semanal()` (regla 10), `mensual()` (reglas 6, 7, 11).

### Task 6: Interfaz

**Files:** Create `apps-script/Index.html`, `Estilos.html`, `Cliente.html`, `VistaCoordinacion.html`, `VistaConductor.html`, `VistaSolicitud.html`

`doGet` entrega `Index` con el perfil; el cliente monta la vista que corresponde. Coordinación: barra lateral con los 10 módulos del diseño. Conductor: pestañas inferiores Hoy, Jornada, Vehículo, Mi mes. Solicitud: formulario y lista "Mis solicitudes".

### Task 7: Guía de instalación y vista previa

**Files:** Create `06 Plataforma/INSTALAR.md`, `tests/vista-previa.html` (carga la interfaz con un `google.script.run` simulado para revisarla en el navegador).

- [ ] Abrir la vista previa en el navegador y revisar las tres vistas.
