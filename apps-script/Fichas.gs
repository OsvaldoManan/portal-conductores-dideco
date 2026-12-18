/**
 * Ficha personal de cada conductor: contacto, edad, emergencia y documentos (carnet, licencia y hoja de vida).
 * Vive aparte de la pestaña Conductores para que estos datos viajen solo cuando se abre la sección Conductores.
 * La consultan Coordinación y Dirección; solo Coordinación la modifica.
 */

var TIPOS_ARCHIVO = ['Carnet frente', 'Carnet reverso', 'Licencia frente', 'Licencia reverso', 'Hoja de vida'];
var PESO_MAXIMO_MB = 8;

function _edadDe(v) {
  var f = fechaDe(v);
  return f ? { edad: edadEn(f, _hoy()), cumpleEn: diasParaCumple(f, _hoy()) } : { edad: '', cumpleEn: '' };
}

function api_fichas() {
  exigir(LECTURA);
  var archivos = leer('Archivos_conductor');
  return paraCliente(leer('Conductores').map(function (c) {
    var f = buscar('Fichas', 'conductor', c.nombre) || {}, e = _edadDe(f.nacimiento);
    return {
      nombre: c.nombre, activo: c.activo, correo: c.correo, patenteHabitual: c.patenteHabitual,
      claseLicencia: c.claseLicencia === 'Por registrar' ? '' : c.claseLicencia, licenciaVence: c.licenciaVence,
      rut: limpiarRut(f.rut) || String(f.rut || ''), telefono: limpiarTelefono(f.telefono) || String(f.telefono || ''),
      nacimiento: f.nacimiento || '', edad: e.edad, cumpleEn: e.cumpleEn,
      emergenciaTelefono: limpiarTelefono(f.emergenciaTelefono) || String(f.emergenciaTelefono || ''),
      emergenciaNombre: f.emergenciaNombre || '', emergenciaParentesco: f.emergenciaParentesco || '', hojaVidaFecha: f.hojaVidaFecha || '',
      archivos: archivos.filter(function (a) { return a.conductor === c.nombre; }).map(function (a) { return { id: a.id, tipo: a.tipo, fecha: a.fecha, formato: a.formato }; })
    };
  }));
}

/** d: campos de la ficha y de Conductores (correo, patenteHabitual, claseLicencia, licenciaVence). esNuevo: crea al conductor. */
function api_guardarFicha(nombre, d, esNuevo) {
  exigir(COORD);
  nombre = String(nombre || '').trim().replace(/\s+/g, ' ');
  if (!nombre) throw new Error('Indique el nombre del conductor.');
  var existe = buscar('Conductores', 'nombre', nombre);
  if (esNuevo && existe) throw new Error('Ya existe un conductor con ese nombre.');
  if (!esNuevo && !existe) throw new Error('No existe el conductor ' + nombre + '.');

  var f = _limpiar(d, ['rut', 'telefono', 'nacimiento', 'emergenciaNombre', 'emergenciaParentesco', 'emergenciaTelefono', 'hojaVidaFecha']);
  if (f.rut) {
    f.rut = limpiarRut(f.rut);
    if (!f.rut) throw new Error('El RUT no es válido. Revise el número y el dígito verificador.');
    var otro = leer('Fichas').filter(function (x) { return x.conductor !== nombre && limpiarRut(x.rut) === f.rut; })[0];
    if (otro) throw new Error('Ese RUT ya está registrado a nombre de ' + otro.conductor + '.');
  }
  [['telefono', 'número de contacto'], ['emergenciaTelefono', 'número de emergencia']].forEach(function (t) {
    if (!f[t[0]]) return;
    f[t[0]] = limpiarTelefono(f[t[0]]);
    if (!f[t[0]]) throw new Error('El ' + t[1] + ' debe tener 9 dígitos, por ejemplo 9 1234 5678.');
  });
  if (f.nacimiento) {
    var edad = edadEn(f.nacimiento, _hoy());
    if (edad < 18 || edad > 90) throw new Error('Revise la fecha de nacimiento.');
  }
  if (f.hojaVidaFecha && f.hojaVidaFecha > _hoy()) throw new Error('La fecha de la hoja de vida no puede ser futura.');

  return conBloqueo(function () {
    api_guardarConductor(nombre, _limpiar(d, ['correo', 'patenteHabitual', 'claseLicencia', 'licenciaVence', 'calidadJuridica', 'topeDiurnas', 'topeNocturnas', 'activo']));
    if (buscar('Fichas', 'conductor', nombre)) actualizar('Fichas', 'conductor', nombre, f);
    else { f.conductor = nombre; agregar('Fichas', f); }
    registrar('Ficha actualizada', nombre); // sin los datos personales
    return true;
  });
}

function _carpetaFichas(nombre) {
  var raiz = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('CARPETA'));
  return _subcarpeta(_subcarpeta(raiz, 'Fichas de conductores'), nombre);
}

/** Guarda un documento y reemplaza el anterior del mismo tipo, que queda 30 días en la papelera de Drive. */
function api_subirArchivo(nombre, tipo, dataUrl) {
  exigir(COORD);
  if (!buscar('Conductores', 'nombre', nombre)) throw new Error('Guarde primero la ficha del conductor.');
  if (TIPOS_ARCHIVO.indexOf(tipo) < 0) throw new Error('Tipo de documento no válido.');
  var m = /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+\/=]+)$/.exec(dataUrl || '');
  if (!m) throw new Error('Suba una foto (JPG o PNG) o un PDF.');
  if (m[2].length * 0.75 > PESO_MAXIMO_MB * 1048576) throw new Error('El archivo supera los ' + PESO_MAXIMO_MB + ' MB.');
  var ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf' }[m[1]];
  var archivo = _carpetaFichas(nombre).createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], tipo + ' ' + isoFecha(_hoy()) + ext));
  return conBloqueo(function () {
    var anteriores = leer('Archivos_conductor').filter(function (a) { return a.conductor === nombre && a.tipo === tipo; });
    var n = agregar('Archivos_conductor', { conductor: nombre, tipo: tipo, fecha: _hoy(), formato: m[1], archivoId: archivo.getId(), subidoPor: correoActual() });
    anteriores.forEach(_quitarArchivo);
    registrar('Documento de conductor guardado', nombre + ' · ' + tipo);
    return paraCliente({ id: n.id, tipo: tipo, fecha: n.fecha, formato: m[1] });
  });
}

function _quitarArchivo(a) {
  eliminar('Archivos_conductor', a.id);
  try { DriveApp.getFileById(a.archivoId).setTrashed(true); } catch (e) { /* ya no estaba en Drive */ }
}

function api_quitarArchivo(id) {
  exigir(COORD);
  var a = buscar('Archivos_conductor', 'id', id);
  if (!a) throw new Error('El documento ya no existe.');
  _quitarArchivo(a);
  registrar('Documento de conductor quitado', a.conductor + ' · ' + a.tipo);
  return true;
}

/** Entrega el contenido: los archivos no se comparten en Drive, y cada consulta queda en la pestaña Registro. */
function api_verArchivo(id) {
  exigir(LECTURA);
  var a = buscar('Archivos_conductor', 'id', id);
  if (!a) throw new Error('El documento ya no existe.');
  var b = DriveApp.getFileById(a.archivoId).getBlob();
  registrar('Documento de conductor consultado', a.conductor + ' · ' + a.tipo);
  return { nombre: a.conductor + ' - ' + a.tipo, formato: a.formato, dataUrl: 'data:' + a.formato + ';base64,' + Utilities.base64Encode(b.getBytes()) };
}
