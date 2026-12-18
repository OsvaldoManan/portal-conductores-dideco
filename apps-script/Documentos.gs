/** Generación de documentos oficiales a partir de las plantillas de Google Docs. */

function _plantillas() {
  var ids = JSON.parse(PropertiesService.getScriptProperties().getProperty('PLANTILLAS') || '{}');
  if (!Object.keys(ids).length) throw new Error('Faltan las plantillas. Ejecute Portal DIDECO › Instalar.');
  return ids;
}

function _carpetaMes(fecha) {
  var raiz = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('CARPETA_DOCUMENTOS'));
  return _subcarpeta(raiz, Utilities.formatDate(fecha || new Date(), ZONA, 'yyyy-MM'));
}

/**
 * Copia la plantilla, reemplaza los marcadores y registra el documento como Borrador.
 * datos: valores de texto; datos.lineas: lista de párrafos; datos.tabla: filas (la primera es el encabezado).
 */
function generarDocumento(tipo, titulo, datos, info) {
  var plantilla = DriveApp.getFileById(_plantillas()[tipo]);
  var copia = plantilla.makeCopy(titulo, _carpetaMes(info && info.fecha));
  var doc = DocumentApp.openById(copia.getId());
  var cuerpo = doc.getBody();
  if (datos.lineas) _expandirLineas(cuerpo, datos.lineas);
  if (datos.tabla) _insertarTabla(cuerpo, datos.tabla);
  for (var k in datos) {
    if (k === 'lineas' || k === 'tabla') continue;
    var v = (datos[k] === null || datos[k] === undefined || datos[k] === '') ? '[por completar]' : String(datos[k]);
    cuerpo.replaceText('\\{\\{' + k + '\\}\\}', v);
  }
  cuerpo.replaceText('\\{\\{[a-zA-Z]+\\}\\}', '[por completar]');
  doc.saveAndClose();
  var registro = agregar('Documentos', {
    creado: new Date(), tipo: PLANTILLAS[tipo], titulo: titulo, referencia: (info && info.referencia) || '',
    reglas: (info && info.reglas) || '', estado: 'Borrador', url: copia.getUrl(), docId: copia.getId(), revisadoPor: ''
  });
  return { id: registro.id, titulo: titulo, url: copia.getUrl() };
}

function _parrafoCon(cuerpo, marcador) {
  var r = cuerpo.findText('\\{\\{' + marcador + '\\}\\}');
  if (!r) return null;
  var el = r.getElement();
  while (el.getType() !== DocumentApp.ElementType.PARAGRAPH) el = el.getParent();
  return el.asParagraph();
}

function _expandirLineas(cuerpo, lineas) {
  var p = _parrafoCon(cuerpo, 'lineas');
  if (!p) return;
  var idx = cuerpo.getChildIndex(p);
  lineas.forEach(function (l, i) {
    var nuevo = p.copy();
    nuevo.setText(l);
    cuerpo.insertParagraph(idx + 1 + i, nuevo);
  });
  p.removeFromParent();
}

function _insertarTabla(cuerpo, filas) {
  var p = _parrafoCon(cuerpo, 'tabla');
  if (!p) return;
  var idx = cuerpo.getChildIndex(p);
  var datos = filas.map(function (f) { return f.map(function (c) { return c === null || c === undefined ? '' : String(c); }); });
  if (datos.length === 1) datos.push(datos[0].map(function (c, i) { return i === 0 ? 'Sin registros en el período' : ''; }));
  var t = cuerpo.insertTable(idx, datos);
  t.setBorderColor('#000000');
  for (var i = 0; i < t.getNumRows(); i++) {
    for (var j = 0; j < t.getRow(i).getNumCells(); j++) {
      var par = t.getCell(i, j).setPaddingTop(2).setPaddingBottom(2).getChild(0).asParagraph();
      _f(par, { b: i === 0, t: 9 });
      par.editAsText().setFontFamily('Times New Roman');
    }
  }
  p.removeFromParent();
}

function _fmtFecha(f) { return Utilities.formatDate(f, ZONA, 'dd-MM-yyyy'); }

/** Documentos de las reglas 1 a 4 para una solicitud aprobada. */
function documentosAlAprobar(sol, vehiculo, conductor) {
  var fecha = fechaDe(sol.fecha);
  var u = umbrales();
  var s = { fecha: fecha, salida: horaTexto(sol.salida), regreso: horaTexto(sol.regreso), fueraComuna: sol.fueraComuna === 'Sí' || sol.fueraComuna === true };
  var reglas = reglasAlAprobar(s, feriados(), u);
  var tipoVeh = vehiculo ? vehiculo.tipo : '';
  var marca = vehiculo && vehiculo.marcaModelo && vehiculo.marcaModelo !== 'Por registrar' ? vehiculo.marcaModelo : '[MARCA Y MODELO]';
  var calidad = conductor && conductor.calidadJuridica && conductor.calidadJuridica !== 'Por registrar'
    ? conductor.calidadJuridica : '[  ] PLANTA     [  ] CONTRATA     [marcar según registro de personal]';
  var cometido = sol.motivo + ', unidad de ' + sol.unidad + ' DIDECO';
  var docs = [];
  var info = { referencia: sol.id, reglas: reglas.join(', '), fecha: fecha };
  var pie = function (regla, extra) {
    return 'Borrador redactado por el Portal DIDECO a partir de la solicitud ' + sol.id + ', regla ' + regla + '. ' + (extra || '') + 'Revise antes de firmar.';
  };

  if (reglas.indexOf(1) >= 0) {
    docs.push(generarDocumento('salida', 'Solicitud de salida ' + sol.id + ' · ' + sol.patente + ' · ' + _fmtFecha(fecha), {
      fechaHoy: Utilities.formatDate(new Date(), ZONA, 'dd / MM / yyyy'), tipo: tipoVeh, patente: sol.patente,
      destino: sol.destino, comision: sol.unidad + ', ' + sol.motivo, fechaSalida: _fmtFecha(fecha), kmSalida: '[al salir]',
      horaSalida: s.salida, horaRegreso: s.regreso, conductor: sol.conductor, observaciones: 'Solicitud ' + sol.id + ' aprobada en el portal',
      informe: 'Se completa al cerrar el viaje en la app con hora de salida, hora de regreso, kilómetros recorridos y novedades.',
      pie: pie(1, 'Kilometraje e informe se completan con el cierre del viaje. ')
    }, info));
  }
  if (reglas.indexOf(2) >= 0 || reglas.indexOf(3) >= 0) {
    var finde = reglas.indexOf(3) >= 0;
    var desde = finde
      ? (fecha.getDay() === 5 && aMinutos(s.salida) <= aMinutos(u.viernesFindeDesde) ? aHora(aMinutos(u.viernesFindeDesde) + 1) : s.salida)
      : aHora(aMinutos(u.permisoDesde) + 1);
    docs.push(generarDocumento('permiso', 'Permiso de circulación ' + sol.id + ' · ' + sol.patente + ' · ' + _fmtFecha(fecha), {
      tipo: tipoVeh, marca: marca, patente: sol.patente, conductor: sol.conductor, calidad: calidad,
      dias: fechaLarga(fecha), desde: desde, hasta: s.regreso, lugar: sol.destino, cometido: cometido,
      pie: pie(finde ? 3 : 2, finde ? 'Salida en fin de semana, festivo o viernes desde las ' + aHora(aMinutos(u.viernesFindeDesde) + 1) + '. ' : 'Regreso después de las ' + u.permisoDesde + '. ') + 'El número de permiso se asigna al firmar. '
    }, info));
  }
  if (reglas.indexOf(4) >= 0) {
    var medio = aMinutos('14:00');
    var sm = aMinutos(s.salida), rm = aMinutos(s.regreso);
    docs.push(generarDocumento('cometido', 'Solicitud de cometido ' + sol.id + ' · ' + _fmtFecha(fecha), {
      funcionario: sol.solicitante, motivo: cometido, lugar: sol.destino, dia: fechaLarga(fecha),
      mananaDesde: sm < medio ? s.salida : ' ', mananaHasta: sm < medio ? (rm <= medio ? s.regreso : '13:59') : ' ',
      tardeDesde: rm > medio ? (sm >= medio ? s.salida : '14:00') : ' ', tardeHasta: rm > medio ? s.regreso : ' ',
      conductor: 'Sí, ' + sol.conductor, patente: sol.patente,
      pie: pie(4, 'Destino fuera de la comuna. Datos del funcionario y tipo de viático por confirmar. ')
    }, info));
  }
  return docs;
}
