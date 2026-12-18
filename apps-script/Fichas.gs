/**
 * Ficha personal de cada conductor: contacto, edad, emergencia y documentos (carnet, licencia y hoja de vida).
 * Vive aparte de la pestaña Conductores para que estos datos viajen solo cuando se abre la sección Conductores.
 * La consultan Coordinación y Dirección; solo Coordinación la modifica.
 * Cada conductor puede enviar la suya desde el celular: queda en Envios_ficha y Archivos_enviados hasta que Coordinación la aprueba.
 */

var TIPOS_ARCHIVO = ['Carnet frente', 'Carnet reverso', 'Licencia frente', 'Licencia reverso', 'Hoja de vida'];
var PESO_MAXIMO_MB = 8;

function _edadDe(v) {
  var f = fechaDe(v);
  return f ? { edad: edadEn(f, _hoy()), cumpleEn: diasParaCumple(f, _hoy()) } : { edad: '', cumpleEn: '' };
}

function _fichaDe(c, archivos) {
  var f = buscar('Fichas', 'conductor', c.nombre) || {}, e = _edadDe(f.nacimiento);
  var lic = _licencia(c, buscar('Flota', 'patente', c.patenteHabitual), _hoy());
  return {
    nombre: c.nombre, activo: c.activo, correo: c.correo, patenteHabitual: c.patenteHabitual,
    claseLicencia: c.claseLicencia === 'Por registrar' ? '' : c.claseLicencia, licenciaVence: c.licenciaVence, licenciaNoSirve: lic && lic.bloquea ? lic.texto : '',
    rut: limpiarRut(f.rut) || String(f.rut || ''), telefono: limpiarTelefono(f.telefono) || String(f.telefono || ''),
    nacimiento: f.nacimiento || '', edad: e.edad, cumpleEn: e.cumpleEn,
    emergenciaTelefono: limpiarTelefono(f.emergenciaTelefono) || String(f.emergenciaTelefono || ''),
    emergenciaNombre: f.emergenciaNombre || '', emergenciaParentesco: f.emergenciaParentesco || '', hojaVidaFecha: f.hojaVidaFecha || '',
    archivos: _archivosDe(archivos, c.nombre)
  };
}
function _archivosDe(lista, nombre) {
  return lista.filter(function (a) { return a.conductor === nombre; }).map(function (a) { return { id: a.id, tipo: a.tipo, fecha: a.fecha, formato: a.formato }; });
}

function api_fichas() {
  var coord = exigir(LECTURA).perfil === PERFILES.COORDINACION;
  var archivos = leer('Archivos_conductor');
  return paraCliente(leer('Conductores').map(function (c) {
    var f = _fichaDe(c, archivos), e = coord && buscar('Envios_ficha', 'conductor', c.nombre);
    if (e && e.estado === 'Por revisar') f.envio = _envioDe(e);
    else if (e && e.estado === 'Devuelto') f.devuelta = true;
    return f;
  }));
}

var CAMPOS_FICHA = ['rut', 'telefono', 'nacimiento', 'emergenciaNombre', 'emergenciaParentesco', 'emergenciaTelefono', 'hojaVidaFecha'];

/** Revisa y ordena los datos personales. propia: la envía el mismo conductor, que no debe ver de quién es un RUT repetido. */
function _validarFicha(nombre, d, propia) {
  var f = _limpiar(d, CAMPOS_FICHA);
  if (f.rut) {
    f.rut = limpiarRut(f.rut);
    if (!f.rut) throw new Error('El RUT no es válido. Revise el número y el dígito verificador.');
    var otro = leer('Fichas').filter(function (x) { return x.conductor !== nombre && limpiarRut(x.rut) === f.rut; })[0];
    if (otro) throw new Error('Ese RUT ya está registrado a nombre de ' + (propia ? 'otra persona. Avise a Coordinación.' : otro.conductor + '.'));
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
  return f;
}

/** d: campos de la ficha y de Conductores (correo, patenteHabitual, claseLicencia, licenciaVence). esNuevo: crea al conductor. */
function api_guardarFicha(nombre, d, esNuevo) {
  exigir(COORD);
  nombre = String(nombre || '').trim().replace(/\s+/g, ' ');
  if (!nombre) throw new Error('Indique el nombre del conductor.');
  var existe = buscar('Conductores', 'nombre', nombre);
  if (esNuevo && existe) throw new Error('Ya existe un conductor con ese nombre.');
  if (!esNuevo && !existe) throw new Error('No existe el conductor ' + nombre + '.');

  var f = _validarFicha(nombre, d);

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

/** Deja el archivo en la carpeta del conductor y devuelve su fila, todavía sin guardar. */
function _crearArchivo(nombre, tipo, dataUrl) {
  if (TIPOS_ARCHIVO.indexOf(tipo) < 0) throw new Error('Tipo de documento no válido.');
  var m = /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+\/=]+)$/.exec(dataUrl || '');
  if (!m) throw new Error('Suba una foto (JPG o PNG) o un PDF.');
  if (m[2].length * 0.75 > PESO_MAXIMO_MB * 1048576) throw new Error('El archivo supera los ' + PESO_MAXIMO_MB + ' MB.');
  var ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf' }[m[1]];
  var archivo = _carpetaFichas(nombre).createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], tipo + ' ' + isoFecha(_hoy()) + ext));
  return { conductor: nombre, tipo: tipo, fecha: _hoy(), formato: m[1], archivoId: archivo.getId(), subidoPor: correoActual() };
}

/** Agrega el documento y quita el anterior del mismo tipo, que queda 30 días en la papelera de Drive. */
function _ponerArchivo(tabla, fila) {
  var anteriores = leer(tabla).filter(function (a) { return a.conductor === fila.conductor && a.tipo === fila.tipo; });
  var n = agregar(tabla, fila);
  anteriores.forEach(function (a) { _quitarArchivo(a, tabla); });
  return { id: n.id, tipo: n.tipo, fecha: n.fecha, formato: n.formato };
}

function api_subirArchivo(nombre, tipo, dataUrl) {
  exigir(COORD);
  if (!buscar('Conductores', 'nombre', nombre)) throw new Error('Guarde primero la ficha del conductor.');
  var fila = _crearArchivo(nombre, tipo, dataUrl);
  return conBloqueo(function () {
    var n = _ponerArchivo('Archivos_conductor', fila);
    registrar('Documento de conductor guardado', nombre + ' · ' + tipo);
    return paraCliente(n);
  });
}

function _quitarArchivo(a, tabla) {
  eliminar(tabla || 'Archivos_conductor', a.id);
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

function _contenido(a) {
  var b = DriveApp.getFileById(a.archivoId).getBlob();
  return { nombre: a.conductor + ' - ' + a.tipo, formato: a.formato, dataUrl: 'data:' + a.formato + ';base64,' + Utilities.base64Encode(b.getBytes()) };
}

/** Entrega el contenido: los archivos no se comparten en Drive, y cada consulta queda en la pestaña Registro. */
function api_verArchivo(id) {
  exigir(LECTURA);
  var enviado = String(id).indexOf(PREFIJOS.Archivos_enviados) === 0, a;
  if (enviado) {
    exigir(COORD);
    a = buscar('Archivos_enviados', 'id', id);
    var e = a && buscar('Envios_ficha', 'conductor', a.conductor);
    if (!e || e.estado !== 'Por revisar') a = null; // el conductor aún lo está preparando
  } else a = buscar('Archivos_conductor', 'id', id);
  if (!a) throw new Error('El documento ya no existe.');
  registrar('Documento de conductor consultado', a.conductor + ' · ' + a.tipo + (enviado ? ' (por revisar)' : ''));
  return _contenido(a);
}

// ---------- Ficha que envía el conductor ----------

var CAMPOS_ENVIO = CAMPOS_FICHA.concat(['claseLicencia', 'licenciaVence']);

function _envioDe(e) {
  var o = { version: e.version, enviado: e.enviado, estado: e.estado, nota: e.nota, archivos: _archivosDe(leer('Archivos_enviados'), e.conductor) };
  CAMPOS_ENVIO.forEach(function (k) { o[k] = e[k]; });
  ['telefono', 'emergenciaTelefono'].forEach(function (k) { o[k] = limpiarTelefono(e[k]) || ''; });
  return o;
}

function _miEnvio(c) { return buscar('Envios_ficha', 'conductor', c.nombre); }

/** Mientras Coordinación revisa, el envío no cambia: así aprueba justo lo que vio. */
function _exigirAbierto(c) {
  var e = _miEnvio(c);
  if (e && e.estado === 'Por revisar') throw new Error('Su envío está en revisión. Toque «Corregir mi envío» para cambiarlo.');
}

function api_miFicha() {
  var c = _conductorActual(), e = _miEnvio(c), f = _fichaDe(c, leer('Archivos_conductor'));
  f.envio = e ? _envioDe(e) : { archivos: _archivosDe(leer('Archivos_enviados'), c.nombre) };
  return paraCliente(f);
}

function api_subirMiArchivo(tipo, dataUrl) {
  var c = _conductorActual();
  _exigirAbierto(c);
  var fila = _crearArchivo(c.nombre, tipo, dataUrl);
  return conBloqueo(function () {
    _cache = {};
    _exigirAbierto(c);
    return paraCliente(_ponerArchivo('Archivos_enviados', fila));
  });
}

function _miArchivo(tabla, id) {
  var c = _conductorActual(), a = buscar(tabla, 'id', id);
  if (!a || a.conductor !== c.nombre) throw new Error('El documento ya no existe.');
  return a;
}

function api_quitarMiArchivo(id) {
  return conBloqueo(function () {
    _cache = {};
    var a = _miArchivo('Archivos_enviados', id);
    _exigirAbierto({ nombre: a.conductor });
    _quitarArchivo(a, 'Archivos_enviados');
    return true;
  });
}

function api_verMiArchivo(id) {
  return _contenido(_miArchivo(String(id).indexOf(PREFIJOS.Archivos_enviados) === 0 ? 'Archivos_enviados' : 'Archivos_conductor', id));
}

/** El conductor envía sus datos. Su correo y su vehículo no cambian por esta vía: los define Coordinación. */
function api_enviarMiFicha(d) {
  var c = _conductorActual();
  d = d || {};
  [['rut', 'su RUT'], ['nacimiento', 'su fecha de nacimiento'], ['telefono', 'su número de contacto'], ['emergenciaNombre', 'el nombre de su contacto de emergencia'],
    ['emergenciaParentesco', 'el parentesco de su contacto de emergencia'], ['emergenciaTelefono', 'el número de su contacto de emergencia'],
    ['claseLicencia', 'su tipo de licencia'], ['licenciaVence', 'el vencimiento de su licencia']].forEach(function (x) {
    if (!String(d[x[0]] || '').trim()) throw new Error('Falta ' + x[1] + '.');
  });
  var f = _validarEnvio(c.nombre, d, true);
  conBloqueo(function () {
    _cache = {};
    _exigirAbierto(c);
    f.version = 'v' + new Date().getTime(); f.enviado = new Date(); f.estado = 'Por revisar'; f.nota = '';
    if (_miEnvio(c)) actualizar('Envios_ficha', 'conductor', c.nombre, f);
    else { f.conductor = c.nombre; agregar('Envios_ficha', f); }
    registrar('Ficha enviada por el conductor', c.nombre);
  });
  avisar(correosCoordinacion(), 'Ficha por revisar · ' + c.nombre, '<p><b>' + esc(c.nombre) + '</b> envió sus datos y documentos. Revíselos en la sección Conductores.</p>');
  return api_miFicha();
}

function _validarEnvio(nombre, d, propia) {
  var f = _validarFicha(nombre, d, propia);
  [['emergenciaNombre', 'nombre del contacto de emergencia'], ['emergenciaParentesco', 'parentesco']].forEach(function (x) {
    f[x[0]] = limpiarNombre(f[x[0]]);
    if (!f[x[0]]) throw new Error('Revise el ' + x[1] + ': use solo letras.');
  });
  f.claseLicencia = limpiarClases(d.claseLicencia);
  if (!f.claseLicencia) throw new Error('Marque su tipo de licencia.');
  f.licenciaVence = fechaDe(d.licenciaVence);
  if (!f.licenciaVence) throw new Error('Revise el vencimiento de la licencia.');
  return f;
}

/** Retira el envío para corregirlo. Conserva lo escrito y los archivos. */
function api_corregirMiFicha() {
  var c = _conductorActual();
  conBloqueo(function () {
    _cache = {};
    var e = _miEnvio(c);
    if (e && e.estado === 'Por revisar') actualizar('Envios_ficha', 'conductor', c.nombre, { estado: 'En corrección' });
  });
  return api_miFicha();
}

/** version: la que Coordinación tenía a la vista. Si el conductor la cambió entremedio, no se aprueba a ciegas. */
function api_revisarFicha(nombre, version, aprobar, nota) {
  exigir(COORD);
  nota = String(nota || '').trim().slice(0, 500);
  if (!aprobar && !nota) throw new Error('Indique qué debe corregir el conductor.');
  conBloqueo(function () {
    _cache = {};
    var e = buscar('Envios_ficha', 'conductor', nombre);
    if (!e || e.estado !== 'Por revisar' || e.version !== version) throw new Error('El conductor cambió o retiró este envío. Vuelva a abrir la sección.');
    if (!aprobar) {
      actualizar('Envios_ficha', 'conductor', nombre, { estado: 'Devuelto', nota: nota });
      registrar('Ficha devuelta al conductor', nombre);
      return;
    }
    var f = _validarEnvio(nombre, e);
    actualizar('Conductores', 'nombre', nombre, { claseLicencia: f.claseLicencia, licenciaVence: f.licenciaVence });
    delete f.claseLicencia; delete f.licenciaVence;
    if (!f.hojaVidaFecha) delete f.hojaVidaFecha; // lo que no envió no borra lo registrado
    if (buscar('Fichas', 'conductor', nombre)) actualizar('Fichas', 'conductor', nombre, f);
    else { f.conductor = nombre; agregar('Fichas', f); }
    leer('Archivos_enviados').filter(function (a) { return a.conductor === nombre; }).forEach(function (a) {
      _ponerArchivo('Archivos_conductor', { conductor: nombre, tipo: a.tipo, fecha: a.fecha, formato: a.formato, archivoId: a.archivoId, subidoPor: a.subidoPor });
      eliminar('Archivos_enviados', a.id);
    });
    // Los datos ya están en Fichas: no se guarda una segunda copia
    _borrarFila('Envios_ficha', 'conductor', nombre);
    registrar('Ficha aprobada', nombre);
  });
  avisar(correoConductor(nombre), aprobar ? 'Sus datos fueron aprobados' : 'Revise sus datos en el portal',
    aprobar ? '<p>Coordinación aprobó sus datos y documentos. No necesita hacer nada más.</p>' : '<p>Coordinación pidió una corrección. Abra el portal y entre a <b>Mis datos</b> para ver el detalle.</p>');
  return true;
}
