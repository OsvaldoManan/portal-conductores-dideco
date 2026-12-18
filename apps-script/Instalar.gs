/**
 * Instalador del Portal DIDECO. Se ejecuta una vez desde el menú Portal DIDECO › Instalar.
 * Es idempotente: no duplica pestañas, datos, carpetas, plantillas ni activadores.
 */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Portal DIDECO')
    .addItem('Instalar o reparar', 'instalar')
    .addItem('Abrir el portal', 'abrirPortal')
    .addSeparator()
    .addItem('Ejecutar alertas diarias ahora', 'diaria')
    .addItem('Enviar calendarización semanal ahora', 'semanal')
    .addItem('Generar documentos del cierre de mes ahora', 'mensual')
    .addToUi();
}

function abrirPortal() {
  var url = umbrales().urlPortal || ScriptApp.getService().getUrl();
  var html = HtmlService.createHtmlOutput(url
    ? '<p style="font-family:sans-serif">Portal: <a href="' + url + '" target="_blank">' + url + '</a></p>'
    : '<p style="font-family:sans-serif">Publique primero la aplicación web (Implementar › Nueva implementación).</p>').setWidth(460).setHeight(120);
  SpreadsheetApp.getUi().showModalDialog(html, NOMBRE_PORTAL);
}

var COLUMNAS_TEXTO = ['id', 'patente', 'patenteHabitual', 'salida', 'regreso', 'horaSalida', 'horaLlegada', 'entrada',
  'inicioColacion', 'finColacion', 'ultimoFolio', 'idSolicitud', 'idOT', 'valor', 'clave', 'rut', 'telefono', 'emergenciaTelefono'];

function instalar() {
  var libroActual = libro();
  libroActual.setSpreadsheetTimeZone(ZONA);
  for (var tabla in ESQUEMA) _crearPestana(libroActual, tabla);
  _cache = {};
  _sembrar();
  var carpetas = _carpetas();
  var ids = crearPlantillas(carpetas.plantillas);
  var props = PropertiesService.getScriptProperties();
  props.setProperty('CARPETA', carpetas.raiz.getId());
  props.setProperty('CARPETA_DOCUMENTOS', carpetas.documentos.getId());
  props.setProperty('CARPETA_FOTOS', carpetas.fotos.getId());
  props.setProperty('PLANTILLAS', JSON.stringify(ids));
  _activadores();
  var hojaInicial = libroActual.getSheetByName('Hoja 1') || libroActual.getSheetByName('Sheet1');
  if (hojaInicial && libroActual.getSheets().length > 1) libroActual.deleteSheet(hojaInicial);
  registrar('Instalación', 'Pestañas, datos, carpetas, plantillas y activadores');
  SpreadsheetApp.getUi().alert('Portal DIDECO instalado.\n\nCarpeta en Drive: ' + carpetas.raiz.getUrl() +
    '\n\nSiguiente paso: Implementar › Nueva implementación › Aplicación web (ver INSTALAR.md).');
}

function _crearPestana(l, tabla) {
  var h = l.getSheetByName(tabla);
  var cab = ESQUEMA[tabla];
  if (!h) h = l.insertSheet(tabla);
  var actuales = h.getLastColumn() ? encabezados(h) : [];
  // Agrega columnas nuevas al final sin tocar las existentes
  cab.forEach(function (c) { if (actuales.indexOf(c) < 0) actuales.push(c); });
  h.getRange(1, 1, 1, actuales.length).setValues([actuales]).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
  h.setFrozenRows(1);
  actuales.forEach(function (c, i) {
    var col = h.getRange(2, i + 1, Math.max(h.getMaxRows() - 1, 1), 1);
    if (COLUMNAS_TEXTO.indexOf(c) >= 0) col.setNumberFormat('@');
    else if (COLUMNAS_FECHA.indexOf(c) >= 0) col.setNumberFormat(c === 'recibida' || c === 'creado' || c === 'resueltaEl' ? 'dd-MM-yyyy HH:mm' : 'dd-MM-yyyy');
  });
}

function _vacia(tabla) { return leer(tabla).length === 0; }

function _sembrar() {
  if (_vacia('Flota')) {
    // Datos reales de la planilla de vehículos de DIDECO (hoja maestra). Capacidades de ejemplo, por confirmar.
    [
      ['EJMP-01', 'Camioneta', 'Operativa', 'Errázuriz 242', 'Con TAG', 4, '0025974'],
      ['EJMP-02', 'Camioneta', 'Operativa', 'Errázuriz 242', 'Con TAG', 4, '0028138 a 0028139'],
      ['EJMP-03', 'Camioneta', 'Operativa', 'Errázuriz 242', 'Con TAG', 4, '0024593 a 0024594'],
      ['EJMP-04', 'Camión', 'Operativa', 'Errázuriz 242', 'Con TAG', 2, '0029413 a 0029415'],
      ['EJMP-05', 'Minibús', 'Operativa', 'Centro Cultural Rosario', 'Con TAG', 19, '0027739 a 0027740'],
      ['EJMP-06', 'Camioneta', 'Operativa', 'Errázuriz 242 / Edificio Consistorial', 'Con TAG', 4, '0026960 a 0026961'],
      ['EJMP-07', 'Furgón', 'Operativa', 'Serrano / Educación', 'Con TAG', 9, 'Sin movimiento en junio'],
      ['EJMP-08', 'Camioneta', 'Sin movimiento', 'Errázuriz 242', 'Sin TAG', 4, '0024357 a 0024358'],
      ['EJMP-09', 'Furgón', 'Sin movimiento', 'Gimnasio Municipal', 'TAG devuelto a DAF', 9, 'Sin movimiento'],
      ['EJMP-10', 'Furgón', 'Sin movimiento', 'Gimnasio Municipal', 'TAG devuelto a DAF', 9, 'Sin movimiento'],
      ['EJMP-11', 'Furgón', 'Sin movimiento', 'Gimnasio Municipal', 'TAG devuelto a DAF', 9, 'Sin movimiento']
    ].forEach(function (f) {
      agregar('Flota', { patente: f[0], tipo: f[1], estado: f[2], ubicacion: f[3], tag: f[4], capacidad: f[5],
        ultimoFolio: f[6], marcaModelo: 'Por registrar', licenciaRequerida: 'Por registrar' });
    });
  }
  if (_vacia('Conductores')) {
    [
      ['Juan Pérez González', 'Por registrar', 'EJMP-01', '', ''],
      ['Pedro Muñoz Silva', 'Por registrar', 'EJMP-02', '', ''],
      ['Carlos Díaz Morales', 'Por registrar', 'EJMP-03', '', ''],
      ['Jorge Rojas Fuentes', 'Por registrar', 'EJMP-06', '', ''],
      ['Mario Araya Castro', 'Planta, auxiliar grado 15', 'EJMP-05', '', 20]
    ].forEach(function (f) {
      agregar('Conductores', { nombre: f[0], calidadJuridica: f[1], patenteHabitual: f[2], correo: '',
        claseLicencia: 'Por registrar', topeDiurnas: f[3], topeNocturnas: f[4], activo: 'Sí' });
    });
  }
  if (_vacia('Calendarizacion')) {
    var C = { P: 'Juan Pérez González', H: 'Pedro Muñoz Silva', E: 'Carlos Díaz Morales', J: 'Jorge Rojas Fuentes' };
    [
      ['Lunes', 'Mañana', 'Social', 'P'], ['Lunes', 'Mañana', 'Programa Familia', 'H'], ['Lunes', 'Mañana', 'Vínculos', 'J'], ['Lunes', 'Mañana', 'RSH', 'E'],
      ['Lunes', 'Tarde', 'Programa Familia', 'H'], ['Lunes', 'Tarde', 'Vínculos', 'J'], ['Lunes', 'Tarde', 'RSH', 'P'], ['Lunes', 'Tarde', 'PRILAX', 'E'],
      ['Martes', 'Mañana', 'Social Tribunal', 'P'], ['Martes', 'Mañana', 'OLN', 'J'], ['Martes', 'Mañana', 'Programa Familia', 'H'], ['Martes', 'Mañana', 'PRILAX', 'E'],
      ['Martes', 'Tarde', 'OLN', 'J'], ['Martes', 'Tarde', 'Familia', 'H'], ['Martes', 'Tarde', 'PRILAX', 'E'], ['Martes', 'Tarde', 'RSH', 'P'],
      ['Miércoles', 'Mañana', 'Social', 'P'], ['Miércoles', 'Mañana', 'RSH', 'J'], ['Miércoles', 'Mañana', 'Adulto Mayor', 'E'], ['Miércoles', 'Mañana', 'PRILAX', 'H'],
      ['Miércoles', 'Tarde', 'SENDA', 'J'], ['Miércoles', 'Tarde', 'RSH', 'P'], ['Miércoles', 'Tarde', 'Adulto Mayor', 'E'], ['Miércoles', 'Tarde', 'PRILAX', 'H'],
      ['Jueves', 'Mañana', 'Social', 'P'], ['Jueves', 'Mañana', 'Desarrollo Económico', 'E'], ['Jueves', 'Mañana', 'OLN', 'J'], ['Jueves', 'Mañana', 'Familia', 'H'],
      ['Jueves', 'Tarde', 'Discapacidad', 'P'], ['Jueves', 'Tarde', 'Vínculos', 'E'], ['Jueves', 'Tarde', 'OLN', 'J'], ['Jueves', 'Tarde', 'Familia', 'H'],
      ['Viernes', 'Mañana', 'RSH', 'P'], ['Viernes', 'Mañana', 'Turismo', 'E'], ['Viernes', 'Mañana', 'Vivienda', 'J'], ['Viernes', 'Mañana', 'Familia', 'H']
    ].forEach(function (f) { agregar('Calendarizacion', { dia: f[0], bloque: f[1], unidad: f[2], conductor: C[f[3]] }); });
  }
  if (_vacia('Umbrales')) {
    var k;
    for (k in UMBRALES_POR_DEFECTO) agregar('Umbrales', { clave: k, valor: String(UMBRALES_POR_DEFECTO[k]), descripcion: DESCRIPCION_UMBRALES[k] || '' });
    for (k in CONFIG_POR_DEFECTO) agregar('Umbrales', { clave: k, valor: String(CONFIG_POR_DEFECTO[k]), descripcion: DESCRIPCION_UMBRALES[k] || '' });
  }
  if (_vacia('Feriados')) {
    // Feriados nacionales; verificar cada año con el calendario oficial.
    [
      ['2026-12-08', 'Inmaculada Concepción'], ['2026-12-25', 'Navidad'],
      ['2027-01-01', 'Año Nuevo'], ['2027-03-26', 'Viernes Santo'], ['2027-03-27', 'Sábado Santo'],
      ['2027-05-01', 'Día del Trabajo'], ['2027-05-21', 'Glorias Navales'], ['2027-06-21', 'Día de los Pueblos Indígenas'],
      ['2027-06-28', 'San Pedro y San Pablo'], ['2027-07-16', 'Virgen del Carmen'], ['2027-08-15', 'Asunción de la Virgen'],
      ['2027-09-18', 'Independencia Nacional'], ['2027-09-19', 'Glorias del Ejército'], ['2027-10-11', 'Encuentro de Dos Mundos'],
      ['2027-10-31', 'Iglesias Evangélicas'], ['2027-11-01', 'Todos los Santos'], ['2027-12-08', 'Inmaculada Concepción'],
      ['2027-12-25', 'Navidad']
    ].forEach(function (f) { agregar('Feriados', { fecha: fechaDe(f[0]), nombre: f[1] }); });
  }
  if (_vacia('Usuarios')) {
    agregar('Usuarios', { correo: correoActual(), nombre: 'Coordinación DIDECO', perfil: PERFILES.COORDINACION, unidad: 'DIDECO' });
  }
}

function _subcarpeta(padre, nombre) {
  var it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

function _carpetas() {
  var props = PropertiesService.getScriptProperties();
  var raiz = null;
  try { if (props.getProperty('CARPETA')) raiz = DriveApp.getFolderById(props.getProperty('CARPETA')); } catch (e) { raiz = null; }
  if (!raiz) {
    var archivo = DriveApp.getFileById(libro().getId());
    var padres = archivo.getParents();
    raiz = _subcarpeta(padres.hasNext() ? padres.next() : DriveApp.getRootFolder(), 'Portal DIDECO');
  }
  return {
    raiz: raiz,
    plantillas: _subcarpeta(raiz, 'Plantillas'),
    documentos: _subcarpeta(raiz, 'Documentos'),
    fotos: _subcarpeta(raiz, 'Fotos')
  };
}

function _activadores() {
  var existentes = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (existentes.indexOf('diaria') < 0) ScriptApp.newTrigger('diaria').timeBased().everyDays(1).atHour(7).inTimezone(ZONA).create();
  if (existentes.indexOf('semanal') < 0) ScriptApp.newTrigger('semanal').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).inTimezone(ZONA).create();
  // mensual() se revisa cada día y solo actúa el primer día hábil del mes.
  if (existentes.indexOf('mensualSiCorresponde') < 0) ScriptApp.newTrigger('mensualSiCorresponde').timeBased().everyDays(1).atHour(8).inTimezone(ZONA).create();
}
