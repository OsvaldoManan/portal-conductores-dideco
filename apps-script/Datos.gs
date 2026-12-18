/** Acceso a la planilla: cada pestaña se lee y escribe como una lista de objetos. */

var _cache = {};

function libro() { return SpreadsheetApp.getActive(); }

function hoja(tabla) {
  var h = libro().getSheetByName(tabla);
  if (h) return h;
  // En un portal ya instalado, las pestañas que agrega una versión nueva se crean solas
  if (ESQUEMA[tabla] && libro().getSheetByName('Flota')) {
    return conBloqueo(function () {
      if (!libro().getSheetByName(tabla)) _crearPestana(libro(), tabla);
      return libro().getSheetByName(tabla);
    });
  }
  throw new Error('Falta la pestaña ' + tabla + '. Ejecute Portal DIDECO › Instalar.');
}

function encabezados(h) {
  return h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0].map(String);
}

/** Lee la pestaña completa en una sola consulta a la planilla: cada consulta cuesta décimas de segundo. */
function leer(tabla) {
  if (_cache[tabla]) return _cache[tabla];
  var filas = hoja(tabla).getDataRange().getValues();
  var cab = (filas.shift() || []).map(String);
  var lista = [];
  filas.forEach(function (f, i) {
    if (f.join('') === '') return;
    var o = { _fila: i + 2 };
    cab.forEach(function (c, j) { o[c] = f[j]; });
    lista.push(o);
  });
  return (_cache[tabla] = lista);
}

function buscar(tabla, campo, valor) {
  var lista = leer(tabla);
  for (var i = 0; i < lista.length; i++) if (String(lista[i][campo]) === String(valor)) return lista[i];
  return null;
}

function _siguienteId(tabla) {
  var pref = PREFIJOS[tabla];
  var max = 0;
  leer(tabla).forEach(function (o) {
    var n = parseInt(String(o.id).replace(pref, ''), 10);
    if (n > max) max = n;
  });
  var s = String(max + 1);
  while (s.length < 3) s = '0' + s;
  return pref + s;
}

function _fila(cab, obj) {
  return cab.map(function (c) {
    var v = obj[c];
    if (v === undefined || v === null) return '';
    if (Array.isArray(v)) v = v.join(', ');
    // Un texto que empieza con = se guardaría como fórmula: el espacio lo deja como texto
    return typeof v === 'string' && v.charAt(0) === '=' ? ' ' + v : v;
  });
}

function agregar(tabla, obj) {
  return conBloqueo(function () {
    delete _cache[tabla];
    var h = hoja(tabla);
    var cab = encabezados(h);
    if (PREFIJOS[tabla] && !obj.id) obj.id = _siguienteId(tabla);
    h.appendRow(_fila(cab, obj));
    delete _cache[tabla];
    return obj;
  });
}

function actualizar(tabla, campoClave, valorClave, cambios) {
  return conBloqueo(function () {
    delete _cache[tabla];
    var o = buscar(tabla, campoClave, valorClave);
    if (!o) throw new Error('No existe ' + valorClave + ' en ' + tabla + '.');
    var h = hoja(tabla);
    var cab = encabezados(h);
    for (var k in cambios) if (cab.indexOf(k) >= 0) o[k] = cambios[k];
    h.getRange(o._fila, 1, 1, cab.length).setValues([_fila(cab, o)]);
    delete _cache[tabla];
    return o;
  });
}

/** Borra la fila con ese id. */
function eliminar(tabla, id) { return _borrarFila(tabla, 'id', id); }

function _borrarFila(tabla, campo, valor) {
  return conBloqueo(function () {
    delete _cache[tabla];
    var o = buscar(tabla, campo, valor);
    if (!o) throw new Error('No existe ' + valor + '.');
    hoja(tabla).deleteRow(o._fila);
    delete _cache[tabla];
    return o;
  });
}

var _bloqueos = 0;
function conBloqueo(fn) {
  if (_bloqueos > 0) return fn();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  _bloqueos++;
  try { return fn(); } finally { _bloqueos--; lock.releaseLock(); }
}

function registrar(accion, detalle) {
  var h = hoja('Registro');
  h.appendRow([new Date(), correoActual(), accion, typeof detalle === 'string' ? detalle : JSON.stringify(detalle)]);
}

/** Umbrales de la pestaña, con números convertidos y valores por defecto para los que falten. */
function umbrales() {
  var u = {}, k;
  for (k in UMBRALES_POR_DEFECTO) u[k] = UMBRALES_POR_DEFECTO[k];
  for (k in CONFIG_POR_DEFECTO) u[k] = CONFIG_POR_DEFECTO[k];
  leer('Umbrales').forEach(function (f) {
    var v = f.valor;
    if (v === '' || v === null) return;
    if (v instanceof Date) v = Utilities.formatDate(v, ZONA, 'HH:mm');
    u[f.clave] = (typeof UMBRALES_POR_DEFECTO[f.clave] === 'number') ? +v : String(v);
  });
  return u;
}

function feriados() {
  return leer('Feriados').map(function (f) { return f.fecha instanceof Date ? isoFecha(f.fecha) : String(f.fecha); });
}

function correoActual() {
  return String(Session.getActiveUser().getEmail() || '').toLowerCase();
}

function usuarioActual() {
  var correo = correoActual();
  var u = null;
  leer('Usuarios').forEach(function (f) { if (String(f.correo).toLowerCase().trim() === correo) u = f; });
  if (u) return { correo: correo, nombre: String(u.nombre), perfil: String(u.perfil), unidad: String(u.unidad || '') };
  var c = null;
  leer('Conductores').forEach(function (f) { if (String(f.correo).toLowerCase().trim() === correo) c = f; });
  if (c) return { correo: correo, nombre: String(c.nombre), perfil: PERFILES.CONDUCTOR, unidad: '' };
  return { correo: correo, nombre: correo.split('@')[0], perfil: PERFILES.SOLICITANTE, unidad: '' };
}

function exigir(perfiles) {
  var u = usuarioActual();
  if (!correoActual()) throw new Error('No se pudo identificar su cuenta. Ingrese con su correo @' + DOMINIO + '.');
  if (perfiles.indexOf(u.perfil) < 0) throw new Error('Sin permiso para esta acción.');
  return u;
}

/** Convierte fechas a texto para enviarlas al navegador (google.script.run no admite Date). */
function paraCliente(x) {
  if (x instanceof Date) {
    // Sin Utilities.formatDate: el proyecto corre en la zona de ZONA y estas conversiones son cientos
    var min = x.getHours() * 60 + x.getMinutes();
    return isoFecha(x) + (min ? 'T' + aHora(min) : '');
  }
  if (Array.isArray(x)) return x.map(paraCliente);
  if (x && typeof x === 'object') {
    var o = {};
    for (var k in x) if (k !== '_fila') o[k] = paraCliente(x[k]);
    return o;
  }
  return x;
}

/** Fecha desde texto 'yyyy-MM-dd' o Date. */
function fechaDe(v) {
  if (v instanceof Date) return soloFecha(v);
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

function horaTexto(v) {
  if (v instanceof Date) return Utilities.formatDate(v, ZONA, 'HH:mm');
  return String(v || '');
}

function fechaLarga(f) {
  var dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var d = dias[f.getDay()];
  return d.charAt(0).toUpperCase() + d.slice(1) + ' ' + f.getDate() + ' de ' + meses[f.getMonth()] + ' de ' + f.getFullYear();
}

function nombreMes(m) {
  return ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][m];
}
