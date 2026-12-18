/*
 * Simulador de los servicios de Google Apps Script para probar el portal en un navegador.
 * Planilla en memoria, correos y documentos registrados en la consola. Solo para pruebas.
 */
var SIM = { usuario: 'coordinacion.dideco@munirengo.cl', correos: [], documentos: [], props: {} };

function _hojaSim(nombre) {
  var datos = [];
  var h = {
    nombre: nombre, datos: datos,
    getName: function () { return nombre; },
    getLastRow: function () { return datos.length; },
    getLastColumn: function () { return datos.reduce(function (m, f) { return Math.max(m, f.length); }, 0); },
    getMaxRows: function () { return Math.max(1000, datos.length); },
    getDataRange: function () { return h.getRange(1, 1, Math.max(1, h.getLastRow()), Math.max(1, h.getLastColumn())); },
    setFrozenRows: function () { return h; },
    appendRow: function (fila) { datos.push(fila.slice()); return h; },
    deleteRow: function (n) { datos.splice(n - 1, 1); },
    getRange: function (r, c, nr, nc) {
      nr = nr || 1; nc = nc || 1;
      var rango = {
        getValues: function () {
          var out = [];
          for (var i = 0; i < nr; i++) { var f = []; for (var j = 0; j < nc; j++) { var v = (datos[r - 1 + i] || [])[c - 1 + j]; f.push(v === undefined ? '' : v); } out.push(f); }
          return out;
        },
        setValues: function (vals) {
          for (var i = 0; i < vals.length; i++) { while (datos.length < r + i) datos.push([]); for (var j = 0; j < vals[i].length; j++) datos[r - 1 + i][c - 1 + j] = vals[i][j]; }
          return rango;
        }
      };
      ['setNumberFormat', 'setFontWeight', 'setBackground', 'setFontColor'].forEach(function (m) { rango[m] = function () { return rango; }; });
      return rango;
    }
  };
  return h;
}

var _LIBRO = { hojas: [_hojaSim('Hoja 1')] };
var SpreadsheetApp = {
  getActive: function () {
    return {
      getId: function () { return 'libro-sim'; },
      setSpreadsheetTimeZone: function () {},
      getSheets: function () { return _LIBRO.hojas; },
      getSheetByName: function (n) { return _LIBRO.hojas.filter(function (h) { return h.nombre === n; })[0] || null; },
      insertSheet: function (n) { var h = _hojaSim(n); _LIBRO.hojas.push(h); return h; },
      deleteSheet: function (h) { _LIBRO.hojas.splice(_LIBRO.hojas.indexOf(h), 1); }
    };
  },
  getUi: function () { return { alert: function (t) { console.log('[alerta] ' + t); }, createMenu: function () { var m = { addItem: function () { return m; }, addSeparator: function () { return m; }, addToUi: function () {} }; return m; } }; }
};

var Session = { getActiveUser: function () { return { getEmail: function () { return SIM.usuario; } }; } };
var LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };
var PropertiesService = { getScriptProperties: function () { return { getProperty: function (k) { return SIM.props[k] || null; }, setProperty: function (k, v) { SIM.props[k] = v; } }; } };

var Utilities = {
  formatDate: function (d, tz, fmt) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return fmt.replace(/'([^']*)'|yyyy|MM|dd|HH|mm/g, function (t, lit) {
      if (lit !== undefined) return lit;
      return { yyyy: d.getFullYear(), MM: p(d.getMonth() + 1), dd: p(d.getDate()), HH: p(d.getHours()), mm: p(d.getMinutes()) }[t];
    });
  },
  base64Decode: function (t) { return t; }, base64Encode: function (t) { return t; }, // en el simulador los bytes son el mismo texto
  newBlob: function (b) { return { getBytes: function () { return b; } }; }
};

var _idSim = 0;
function _archivoSim(nombre) {
  var id = 'arch-' + (++_idSim);
  return { getId: function () { return id; }, getUrl: function () { return 'https://docs.google.com/document/d/' + id + '/edit'; }, getName: function () { return nombre; },
    makeCopy: function (n) { SIM.documentos.push(n); console.log('[documento] ' + n); return _archivoSim(n); }, moveTo: function () {}, getParents: function () { return _iter([_carpetaSim('Raíz')]); } };
}
function _iter(lista) { var i = 0; return { hasNext: function () { return i < lista.length; }, next: function () { return lista[i++]; } }; }
function _carpetaSim(nombre) {
  return { getId: function () { return 'carpeta-' + nombre; }, getUrl: function () { return 'https://drive.google.com/'; }, getFoldersByName: function () { return _iter([]); },
    createFolder: function (n) { return _carpetaSim(n); }, getFilesByName: function () { return _iter([]); }, createFile: function (b) { var a = _archivoSim('foto'); _BLOBS[a.getId()] = b; return a; } };
}
var _BLOBS = {};
var DriveApp = { getFileById: function (id) { var a = _archivoSim(id); a.getBlob = function () { return _BLOBS[id]; }; a.setTrashed = function () { delete _BLOBS[id]; }; return a; }, getFolderById: function (id) { return _carpetaSim(id); }, getRootFolder: function () { return _carpetaSim('Raíz'); } };
var DocumentApp = {
  openById: function () { return { getBody: function () { return { replaceText: function () {}, findText: function () { return null; } }; }, saveAndClose: function () {} }; },
  ElementType: {}, Attribute: {}, HorizontalAlignment: {}, VerticalAlignment: {}
};
var MailApp = { sendEmail: function (o) { SIM.correos.push(o); console.log('[correo] a ' + o.to + ': ' + o.subject); } };
var ScriptApp = { getProjectTriggers: function () { return []; }, getService: function () { return { getUrl: function () { return ''; } }; } };

/** Dibujo que hace de documento: no imita un carnet real. */
function _credencialSim(tipo) {
  var c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = 640; c.height = 400; x.fillStyle = '#E8EDF3'; x.fillRect(0, 0, 640, 400); x.fillStyle = '#2C4A6B'; x.textAlign = 'center';
  x.font = '700 34px sans-serif'; x.fillText(tipo, 320, 190); x.font = '22px sans-serif'; x.fillText('Imagen de ejemplo', 320, 235);
  return c.toDataURL('image/png').split(',')[1];
}

/** Instala la planilla en memoria con los datos reales de la hoja maestra y agrega datos de demostración. */
function instalarSimulado() {
  var l = SpreadsheetApp.getActive();
  for (var t in ESQUEMA) _crearPestana(l, t);
  _cache = {};
  _sembrar();
  SIM.props.PLANTILLAS = JSON.stringify({ salida: 'p1', permiso: 'p2', cometido: 'p3', bitacora: 'p4', memo_bitacoras: 'p5', memo_horas: 'p6', memo_tag: 'p7' });
  SIM.props.CARPETA_DOCUMENTOS = 'docs'; SIM.props.CARPETA_FOTOS = 'fotos'; SIM.props.CARPETA = 'raiz';
  _cache = {};
  // Datos de demostración (no reales)
  var correos = { 'Juan Pérez González': 'juan.perez', 'Pedro Muñoz Silva': 'pedro.munoz', 'Carlos Díaz Morales': 'carlos.diaz', 'Jorge Rojas Fuentes': 'jorge.rojas', 'Mario Araya Castro': 'mario.araya' };
  for (var n in correos) actualizar('Conductores', 'nombre', n, { correo: correos[n] + '@munirengo.cl', topeDiurnas: 40, topeNocturnas: 20 });
  // Fichas inventadas. La última queda vacía para mostrar cómo se ve una por completar
  var h0 = new Date(), pix = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  Object.keys(correos).slice(0, 4).forEach(function (n, i) {
    var r = String(i + 1), nac = new Date(1968 + i * 6, h0.getMonth() + i * 3, h0.getDate() + (i ? i : 4));
    agregar('Fichas', { conductor: n, rut: r + r + r + r + r + r + r + r + '-' + r, telefono: '90000000' + r, nacimiento: nac, emergenciaNombre: 'Contacto de ejemplo', emergenciaParentesco: ['Cónyuge', 'Hija', 'Hermano', 'Madre'][i], emergenciaTelefono: '90000001' + r, hojaVidaFecha: i < 3 ? new Date(h0.getFullYear(), h0.getMonth(), h0.getDate() - 20 - i) : '' });
    actualizar('Conductores', 'nombre', n, { claseLicencia: ['B', 'A2, B', 'B', 'B, D'][i], licenciaVence: new Date(h0.getFullYear() + 1 + i, 4, 12) });
    TIPOS_ARCHIVO.forEach(function (t, k) {
      if (i === 3 && k > 2) return;
      var a = _archivoSim(t); _BLOBS[a.getId()] = Utilities.newBlob(typeof _credencialSim === 'function' ? _credencialSim(t) : pix);
      agregar('Archivos_conductor', { conductor: n, tipo: t, fecha: new Date(h0.getFullYear(), h0.getMonth(), h0.getDate() - 12), formato: 'image/png', archivoId: a.getId(), subidoPor: SIM.usuario });
    });
  });
  // El quinto conductor ya envió su ficha desde el celular y espera la revisión
  agregar('Envios_ficha', { conductor: 'Mario Araya Castro', version: 'v1', enviado: h0, estado: 'Por revisar', rut: '55555555-5', telefono: '900000005', nacimiento: new Date(1985, 9, 3), emergenciaNombre: 'Contacto de ejemplo', emergenciaParentesco: 'Hermana',
    emergenciaTelefono: '900000015', claseLicencia: 'A3, B', licenciaVence: new Date(h0.getFullYear() + 2, 7, 20), hojaVidaFecha: new Date(h0.getFullYear(), h0.getMonth(), h0.getDate() - 5) });
  TIPOS_ARCHIVO.forEach(function (t) {
    var a = _archivoSim(t); _BLOBS[a.getId()] = Utilities.newBlob(typeof _credencialSim === 'function' ? _credencialSim(t) : pix);
    agregar('Archivos_enviados', { conductor: 'Mario Araya Castro', tipo: t, fecha: h0, formato: 'image/png', archivoId: a.getId(), subidoPor: 'mario.araya@munirengo.cl' });
  });
  leer('Flota').forEach(function (v) { actualizar('Flota', 'patente', v.patente, { licenciaRequerida: { 'Minibús': 'A3', 'Camión': 'A4' }[v.tipo] || 'B' }); });
  agregar('Usuarios', { correo: 'director.dideco@munirengo.cl', nombre: 'Director DIDECO', perfil: 'Dirección', unidad: 'DIDECO' });
  var hoy = soloFecha(new Date());
  function dia(n) { return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n); }
  actualizar('Flota', 'patente', 'EJMP-01', { kmActual: 96410, kmUltimaMantencion: 90120, fechaUltimaMantencion: dia(-150), revisionVence: dia(120), soapVence: dia(100), permisoVence: dia(100) });
  actualizar('Flota', 'patente', 'EJMP-02', { kmActual: 58146, kmUltimaMantencion: 50300, fechaUltimaMantencion: dia(-90), revisionVence: dia(18), soapVence: dia(100), permisoVence: dia(100) });
  actualizar('Flota', 'patente', 'EJMP-03', { kmActual: 112870, kmUltimaMantencion: 103900, fechaUltimaMantencion: dia(-190), revisionVence: dia(200), soapVence: dia(100), permisoVence: dia(100) });
  actualizar('Flota', 'patente', 'EJMP-04', { kmActual: 74320, kmUltimaMantencion: 70100, fechaUltimaMantencion: dia(-60), revisionVence: dia(-3), soapVence: dia(100), permisoVence: dia(100) });
  actualizar('Flota', 'patente', 'EJMP-05', { kmActual: 139200, kmUltimaMantencion: 130000, fechaUltimaMantencion: dia(-100), revisionVence: dia(80), soapVence: dia(80), permisoVence: dia(80) });
  actualizar('Flota', 'patente', 'EJMP-06', { kmActual: 41050, kmUltimaMantencion: 40000, fechaUltimaMantencion: dia(-20), revisionVence: dia(200), soapVence: dia(100), permisoVence: dia(100) });
  [
    ['Turismo', 'Encargado de Turismo', 'turismo@munirengo.cl', 'Apoyo Caravana Navideña Rosario Activo', 'Sector Rosario', 'No', 1, '18:30', '23:00', 3, 2],
    ['Adulto Mayor', 'Encargada Programa Adulto Mayor', 'adultomayor@munirengo.cl', 'Traslado CAM personas mayores', 'Duao, Región del Maule', 'Sí', 8, '07:00', '21:30', 17, 2],
    ['OLN', 'Profesional OLN', 'oln@munirengo.cl', 'Visita domiciliaria urgente', 'Sector Esmeralda', 'No', 0, '09:00', '11:00', 2, 1],
    ['Desarrollo Económico', 'Encargado Fomento Productivo', 'fomento@munirengo.cl', 'Reunión con SERCOTEC', 'Rancagua', 'Sí', 6, '09:30', '13:30', 2, 1]
  ].forEach(function (s) {
    agregar('Solicitudes', { recibida: dia(-1), unidad: s[0], solicitante: s[1], correoSolicitante: s[2], motivo: s[3], destino: s[4], fueraComuna: s[5], fecha: dia(s[6]), salida: s[7], regreso: s[8], pasajeros: s[9], acompanantes: s[10], estado: 'Pendiente' });
  });
  agregar('Solicitudes', { recibida: dia(-5), unidad: 'Vínculos', solicitante: 'Monitora Programa Vínculos', correoSolicitante: 'vinculos@munirengo.cl', motivo: 'Visitas domiciliarias', destino: 'Sector Rosario', fueraComuna: 'No', fecha: hoy, salida: '08:30', regreso: '13:00', pasajeros: 2, acompanantes: 1, estado: 'Aprobada', patente: 'EJMP-02', conductor: 'Pedro Muñoz Silva', reglas: '1' });
  for (var i = 1; i <= 8; i++) {
    var f = dia(-i);
    if (f.getDay() === 0 || f.getDay() === 6) continue;
    ['Juan Pérez González', 'Pedro Muñoz Silva', 'Carlos Díaz Morales', 'Jorge Rojas Fuentes'].forEach(function (c, k) {
      var sal = i % 3 === k % 3 ? '19:' + (10 + k * 10) : '17:30';
      var j = { fecha: f, conductor: c, entrada: '08:30', inicioColacion: '13:00', finColacion: '14:00', salida: sal };
      _calcularJornada(j);
      agregar('Jornadas', j);
      var pat = ['EJMP-01', 'EJMP-02', 'EJMP-03', 'EJMP-06'][k];
      agregar('Viajes', { fecha: f, conductor: c, patente: pat, unidad: ['Social', 'Programa Familia', 'RSH', 'Vínculos'][k], destino: ['Lo de Lobo', 'Rosario', 'Esmeralda', 'Popeta'][(i + k) % 4], motivo: 'Visitas domiciliarias',
        horaSalida: '08:40', kmSalida: 1000 * k + i * 30, horaLlegada: '12:50', kmLlegada: 1000 * k + i * 30 + 12 + k * 4, km: 12 + k * 4, novedad: '', novedadMecanica: 'No', estado: 'Cerrado' });
    });
  }
  agregar('Ordenes_trabajo', { patente: 'EJMP-06', origen: 'Informe diario', descripcion: 'Ruido al frenar en bajada, reportado por el conductor', estado: 'Por cotizar', apertura: dia(-2) });
  agregar('Ordenes_trabajo', { patente: 'EJMP-05', origen: 'Plan de mantención', descripcion: 'Mantención de 140.000 km, aceite, filtros y frenos', estado: 'Orden de compra emitida', apertura: dia(-7) });
  _cache = {};
}

/** Reemplazo de google.script.run: llama a las funciones del servidor como en Apps Script. */
var google = { script: { run: (function () {
  function corredor(ok, mal) {
    return new Proxy({}, { get: function (_, nombre) {
      if (nombre === 'withSuccessHandler') return function (f) { return corredor(f, mal); };
      if (nombre === 'withFailureHandler') return function (f) { return corredor(ok, f); };
      return function () {
        var args = JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments)));
        setTimeout(function () {
          _cache = {}; // en Apps Script cada llamada empieza sin caché
          try {
            var r = window[nombre].apply(null, args);
            (function revisar(x, ruta) {
              if (x instanceof Date) console.error('Fecha sin convertir en la respuesta de ' + nombre + ' en ' + ruta + ': Apps Script la entregaría como null');
              else if (x && typeof x === 'object') for (var k in x) revisar(x[k], ruta + '.' + k);
            })(r, nombre);
            if (ok) ok(r === undefined ? null : JSON.parse(JSON.stringify(r)));
          } catch (e) { console.error(e); if (mal) mal(e); }
        }, 120);
      };
    } });
  }
  return corredor(null, null);
})() } };
