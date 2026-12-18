# Portal de Conductores DIDECO · Municipalidad de Rengo

Plataforma para coordinar la flota y los conductores de la Dirección de Desarrollo Comunitario (DIDECO). Funciona sobre Google Workspace: Google Sheets como base de datos, Apps Script y documentos de Google.

**Entrar al portal:** https://osvaldomanan.github.io/portal-conductores-dideco/ (pide correo y clave, y después la cuenta de Google).

**Demostración:** https://osvaldomanan.github.io/portal-conductores-dideco/demo.html. Usa datos de ejemplo y corre entera en el navegador, sin conectarse a Google. Al entrar puede seguir un recorrido guiado o elegir el rol: Coordinación, Dirección, Conductor o Solicitante.

**El proyecto en una página:** https://osvaldomanan.github.io/portal-conductores-dideco/presentacion.html

## Qué hace

- **Operación:** inicio con alertas e hitos, línea de tiempo del día por vehículo con aviso de choques, calendarización semanal, y requerimientos de salida con revisión automática y sugerencia de vehículo y conductor. Impide asignar a quien tenga la licencia vencida o sin la clase que exige el vehículo. Ausencias y reemplazos: vacaciones, permisos y licencias de los conductores, vehículos con falla, salidas que quedan sin cubrir y quién puede tomarlas.
- **Flota:** ficha de vehículos con vencimientos, plan de mantención y órdenes de trabajo, y bitácoras.
- **Personas:** tabla de conductores con RUT, contacto, licencia, edad, contacto de emergencia y documentos (carnet, licencia y hoja de vida), alertas de horas y horas extras diurnas y nocturnas.
- **Documentos:** redacta como borrador en Google Docs la solicitud de salida, el permiso de circulación, el cometido, la bitácora y los memorándums mensuales a DAF. Aplica 15 reglas de automatización.
- **App del conductor:** un botón principal que muestra el siguiente paso (iniciar jornada, salir, llegué). Registra la jornada, los viajes, el kilometraje y las fotos del vehículo desde el celular. En «Mis datos» completa su ficha y sube sus documentos, que Coordinación aprueba o devuelve.

## Estructura

| Carpeta | Contenido |
|---|---|
| `apps-script/` | Código que se instala en Apps Script, más el manifiesto `appsscript.json` |
| `tests/` | Pruebas de la lógica (`correr.sh`) y simulador de los servicios de Google para la demostración |
| `docs/` | Diseño y plan de la plataforma |
| `INSTALAR.md` | Instalación paso a paso en la cuenta institucional |

## Autoría

Creado por **Osvaldo Mañán Arce** · omanan@munirengo.cl

Administrador Público, Licenciado en Ciencias Políticas, Universidad de Talca.

- Doctorado (c) en Procesos e Instituciones Políticas, Universidad Adolfo Ibáñez
- Diplomado en Gerencia Pública Estratégica, Universidad de Chile
- Diplomado en Innovación y Transformación Digital, Universidad de Chile
- Diplomado en Acción Climática, Universidad de Valparaíso

## Datos de ejemplo

Los nombres de conductores y las patentes de esta copia son de ejemplo. Los datos reales se cargan en la planilla al instalar.
