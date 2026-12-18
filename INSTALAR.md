# Instalar el Portal de Conductores DIDECO

Plataforma en Google Workspace municipal: una planilla de Google Sheets con un proyecto de Apps Script publicado como aplicación web. No requiere servidores ni licencias adicionales.

Tiempo estimado: 30 minutos.

## Antes de empezar

- Use una cuenta @munirengo.cl **de la unidad** (por ejemplo, coordinacion.dideco@munirengo.cl), no una personal. Esa cuenta será dueña de los datos y enviará los correos.
- Pida a la unidad de informática que permita publicar aplicaciones web de Apps Script dentro del dominio. Si la consola de administración lo restringe, la publicación fallará en el paso 5.

## 1. Crear la planilla

1. En Google Drive, cree una carpeta `Portal DIDECO` (idealmente en una unidad compartida de DIDECO).
2. Dentro, cree una hoja de cálculo nueva llamada **Portal DIDECO · Datos**.

## 2. Copiar el código

1. En la planilla: **Extensiones › Apps Script**.
2. En el editor, **Configuración del proyecto (engranaje) › marque "Mostrar el archivo de manifiesto appsscript.json"**.
3. Por cada archivo de la carpeta `apps-script/`, cree un archivo con el mismo nombre (botón **+**, "Secuencia de comandos" para `.gs` y "HTML" para `.html`) y pegue su contenido. Escriba el nombre sin extensión: el editor la agrega.
   - Archivos `.gs`: Api, Config, Correo, Datos, Documentos, Fichas, Instalar, Logica, Logos, Plantillas, Programadas, Reemplazos.
   - Archivos `.html`: Index, Estilos, Cliente, VistaSolicitud, VistaConductor, VistaCoordinacion, VistaFichas.
   - Reemplace el contenido de `appsscript.json` por el de esta carpeta.
4. Borre el archivo `Código.gs` que trae el proyecto vacío.
5. Guarde (Ctrl+S).

Alternativa para quien use la terminal: con [clasp](https://github.com/google/clasp), `clasp create --type sheets --title "Portal DIDECO"` dentro de `apps-script/` y luego `clasp push`.

## 3. Instalar

1. Vuelva a la planilla y recárguela. Aparece el menú **Portal DIDECO**.
2. **Portal DIDECO › Instalar o reparar**. Google pedirá autorizar los permisos (planilla, Drive, Docs, correo y activadores): acepte con la cuenta de la unidad.
3. Ejecute **Instalar o reparar** otra vez después de autorizar.

El instalador:
- Crea las pestañas Flota, Conductores, Usuarios, Calendarizacion, Solicitudes, Viajes, Jornadas, Mantenciones, Ordenes_trabajo, Fotos, Fichas, Archivos_conductor, Envios_ficha, Archivos_enviados, Materiales, Documentos, Feriados, Ausencias, Reemplazos, Umbrales y Registro.
- Carga los datos reales de la hoja maestra: 11 vehículos, 5 conductores y los 36 bloques de la calendarización semanal.
- Crea en Drive las carpetas Plantillas, Documentos y Fotos, y las 7 plantillas de Google Docs con los logos.
- Programa las tareas automáticas: alertas diarias a las 07:00, calendarización a cada conductor los lunes a las 08:00 y cierre de mes el primer día hábil.
- Registra su cuenta como Coordinación.

Puede ejecutarlo de nuevo sin riesgo: no duplica nada.

## 4. Completar los datos pendientes

En la planilla (o después, desde el portal):

| Pestaña | Qué completar |
|---|---|
| Conductores | **Correo @munirengo.cl de cada conductor** (sin esto no puede entrar a la app), calidad jurídica, clase y vencimiento de licencia, topes de horas extras según decreto |
| Flota | **Licencias que sirven para conducir cada vehículo** (sin esto no se compara con la del conductor), marca y modelo, capacidad real, vencimientos de revisión técnica, SOAP y permiso de circulación, kilometraje actual y de la última mantención |
| Umbrales | `dafNombre` (Directora de Administración y Finanzas que firma), `correoCoordinacion` |
| Usuarios | Correo del Director DIDECO con perfil `Dirección`; otras personas de coordinación con perfil `Coordinación` |
| Feriados | Verificar contra el calendario oficial |

Validar con Recursos Humanos y ajustar en Umbrales si corresponde: `nocturnaDesde` (21:00), `descansoH` (10), `jornadaFinLunJue` (17:30) y `jornadaFinVie` (16:30).

## 5. Publicar la aplicación web

1. En el editor de Apps Script: **Implementar › Nueva implementación**.
2. Tipo: **Aplicación web**.
3. Ejecutar como: **Yo** (la cuenta de la unidad).
4. Quién tiene acceso: **Cualquier usuario de munirengo.cl**.
5. **Implementar** y copie la URL.
6. Pegue la URL en la pestaña Umbrales, clave `urlPortal`, para que los correos incluyan el enlace.

Cuando cambie el código más adelante: **Implementar › Administrar implementaciones › editar (lápiz) › Versión: nueva versión**. Así la URL no cambia.

## 6. Repartir el enlace

- **Coordinación y Director**: abren la URL en el computador.
- **Conductores**: abren la URL en el teléfono con su cuenta @munirengo.cl y la agregan a la pantalla de inicio (Chrome: menú › Agregar a pantalla principal).
- **Funcionarios que piden vehículo**: la misma URL; verán solo el formulario y sus solicitudes. Conviene publicarla en la intranet o fijarla en el correo de la Dirección.

## Cómo se usa (resumen)

1. Un funcionario pide un vehículo con el formulario. Recibe confirmación por correo y la coordinación recibe un aviso.
2. Coordinación abre la solicitud, asigna vehículo y conductor y ve los avisos (capacidad, anticipación, descanso, horas extras, vencimientos, cruces de horario).
3. Al aprobar, el portal redacta en Google Docs los documentos que correspondan según las reglas 1 a 4 y avisa al solicitante y al conductor.
4. El conductor marca su jornada, inicia y cierra cada viaje con el kilometraje y reporta novedades. Una falla mecánica abre una orden de trabajo.
5. El primer día hábil del mes se redactan las bitácoras por conductor y los memorándums de bitácoras, horas extras y devolución de TAG a DAF.

Todos los documentos nacen como **Borrador**. Revíselos antes de imprimir y firmar; los números de permiso, memorándum y decreto se asignan al firmar.

## Probar sin Google (para quien mantenga el código)

```bash
tests/correr.sh
```

Ejecuta las 120 pruebas de reglas, horas extras, mantención y vencimientos con JavaScriptCore de macOS.

```bash
python3 tests/construir-vista-previa.py
```

Genera `tests/vista-previa.html`: la interfaz real con el código del servidor sobre una planilla simulada y datos de demostración. Se abre en cualquier navegador y permite elegir el rol al entrar o seguir el recorrido guiado.

## Si algo falla

- **"Falta la pestaña…"**: ejecute Portal DIDECO › Instalar o reparar.
- **Un conductor ve "Su correo no está asociado a un conductor"**: registre su correo en la pestaña Conductores.
- **No llegan correos**: revise la cuota diaria de Apps Script (1.500 destinatarios para cuentas de Workspace) y la pestaña Registro.
- **Cualquier cambio hecho a mano en la planilla** queda vigente de inmediato; no cambie los nombres de la primera fila de cada pestaña.
