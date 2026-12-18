/** Ausencias de conductores y reemplazos: qué salidas quedan sin cubrir y quién puede tomarlas. */

var DIAS_REEMPLAZO = 14; // Hasta cuántos días adelante se revisan los bloques de la calendarización

/** Ausencias con sus fechas convertidas. */
function _ausencias() {
  return leer('Ausencias').map(function (a) {
    return { id: a.id, conductor: a.conductor, desde: fechaDe(a.desde), hasta: fechaDe(a.hasta), jornada: a.jornada, tipo: a.tipo };
  });
}

/** Por qué no puede salir esta combinación en esa fecha, o null. El texto no dice el tipo de ausencia. */
function _problema(conductor, patente, fecha, tramo, u) {
  if (ausenciaEn(_ausencias(), conductor, fecha, tramo, u)) return { tipo: 'conductor', texto: conductor + ' está ausente' };
  var v = patente ? buscar('Flota', 'patente', patente) : null;
  if (v && v.estado !== 'Operativa') return { tipo: 'vehiculo', texto: patente + ' está fuera de servicio' };
  if (v && _vencimientosVehiculo(v, u, fecha).bloquea) return { tipo: 'vehiculo', texto: patente + ' tendrá documentos vencidos' };
  var lic = _licencia(buscar('Conductores', 'nombre', conductor), v, fecha);
  if (lic && lic.bloquea) return { tipo: 'licencia', texto: lic.texto };
  return null;
}

/** Bloques de la calendarización de una fecha, con los reemplazos de ese día ya aplicados. */
function _bloquesDia(fecha, u, fer) {
  var iso = isoFecha(fecha);
  if (fer.indexOf(iso) >= 0) return [];
  var dia = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][fecha.getDay()];
  var hechos = leer('Reemplazos').filter(function (r) { return isoFecha(fechaDe(r.fecha)) === iso; });
  return leer('Calendarizacion').filter(function (c) { return c.dia === dia; }).map(function (c) {
    var h = horarioBloque(c.bloque, fecha, u);
    var r = hechos.filter(function (x) { return x.bloque === c.bloque && x.unidad === c.unidad && x.titular === c.conductor; })[0];
    var conductor = r ? r.conductor : c.conductor;
    var patente = r ? r.patente : (buscar('Conductores', 'nombre', c.conductor) || {}).patenteHabitual || '';
    return { clave: [iso, c.bloque, c.unidad, c.conductor].join('|'), bloque: c.bloque, unidad: c.unidad, titular: c.conductor, conductor: conductor, patente: patente,
      idReemplazo: r ? r.id : '', ini: h.ini, fin: h.fin, problema: fecha >= _hoy() ? _problema(conductor, patente, fecha, h, u) : null };
  });
}

/** Bloques y salidas aprobadas, de hoy en adelante, que no pueden hacerse tal como están asignados. */
function _afectadas(u, fer) {
  var hoy = _hoy(), ahora = aMinutos(Utilities.formatDate(new Date(), ZONA, 'HH:mm')), r = [];
  function vigente(fecha, fin) { return fecha > hoy || fin > ahora; }
  for (var i = 0; i < DIAS_REEMPLAZO; i++) {
    var f = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i);
    _bloquesDia(f, u, fer).forEach(function (b) {
      if (b.problema && vigente(f, b.fin)) r.push({ clave: b.clave, tipo: 'bloque', fecha: f, ini: b.ini, fin: b.fin, bloque: b.bloque, unidad: b.unidad, destino: '',
        titular: b.titular, conductor: b.conductor, patente: b.patente, idReemplazo: b.idReemplazo, motivo: b.problema.texto });
    });
  }
  leer('Solicitudes').forEach(function (s) {
    var f = fechaDe(s.fecha);
    if (s.estado !== 'Aprobada' || !f || f < hoy) return;
    var tramo = { ini: aMinutos(horaTexto(s.salida)), fin: aMinutos(horaTexto(s.regreso)) };
    var p = vigente(f, tramo.fin) && _problema(s.conductor, s.patente, f, tramo, u);
    if (!p || leer('Viajes').some(function (v) { return v.idSolicitud === s.id; })) return;
    r.push({ clave: s.id, tipo: 'salida', fecha: f, ini: tramo.ini, fin: tramo.fin, unidad: s.unidad, destino: s.destino, conductor: s.conductor, patente: s.patente,
      motivo: p.texto, pasajeros: +s.pasajeros || 0, acompanantes: +s.acompanantes || 0 });
  });
  return r.sort(function (a, b) { return a.fecha - b.fecha || a.ini - b.ini; });
}

function _opciones(a, u, fer) {
  return _sugerir({ fecha: a.fecha, salida: aHora(a.ini), regreso: aHora(a.fin), pasajeros: a.pasajeros || 0, acompanantes: a.acompanantes || 0, unidad: a.unidad,
    conductorActual: a.conductor, patenteActual: a.patente }, a.clave, u, fer);
}

function api_reemplazos() {
  exigir(LECTURA);
  var u = umbrales(), fer = feriados(), hoy = _hoy();
  return paraCliente({
    dias: DIAS_REEMPLAZO, tipos: TIPOS_AUSENCIA,
    afectadas: _afectadas(u, fer).map(function (a) { var g = _opciones(a, u, fer); a.opciones = g.opciones; a.descartes = g.descartes; return a; }),
    ausencias: _ausencias().filter(function (a) { return a.hasta >= hoy; }).sort(function (a, b) { return a.desde - b.desde; }),
    hechos: leer('Reemplazos').filter(function (r) { return fechaDe(r.fecha) >= hoy; }).sort(function (a, b) { return fechaDe(a.fecha) - fechaDe(b.fecha); })
  });
}

function api_registrarAusencia(d) {
  var us = exigir(COORD);
  var a = { conductor: d.conductor, desde: fechaDe(d.desde), hasta: fechaDe(d.hasta || d.desde), jornada: d.jornada || 'Todo el día', tipo: d.tipo };
  if (!buscar('Conductores', 'nombre', a.conductor)) throw new Error('Elija el conductor.');
  if (TIPOS_AUSENCIA.indexOf(a.tipo) < 0 || ['Todo el día', 'Mañana', 'Tarde'].indexOf(a.jornada) < 0) throw new Error('Revise el tipo y la jornada de la ausencia.');
  var err = validarAusencia(a, _ausencias());
  if (err) throw new Error(err);
  a.registradaPor = us.correo;
  var n = agregar('Ausencias', a);
  registrar('Ausencia registrada', n.id + ' · ' + a.conductor + ' · ' + isoFecha(a.desde) + ' a ' + isoFecha(a.hasta));
  return { porCubrir: _afectadas(umbrales(), feriados()).length };
}

function api_quitarAusencia(id) {
  exigir(COORD);
  var a = eliminar('Ausencias', id);
  registrar('Ausencia quitada', id + ' · ' + a.conductor);
  return true;
}

/** Saca de servicio un vehículo con falla y abre su orden de trabajo. */
function api_reportarFalla(patente, descripcion) {
  exigir(COORD);
  if (!buscar('Flota', 'patente', patente)) throw new Error('Elija el vehículo.');
  if (!String(descripcion || '').trim()) throw new Error('Describa la falla.');
  actualizar('Flota', 'patente', patente, { estado: 'En taller' });
  var ot = agregar('Ordenes_trabajo', { patente: patente, origen: 'Falla reportada por coordinación', descripcion: String(descripcion).trim(), estado: 'Por cotizar', apertura: _hoy() });
  registrar('Vehículo fuera de servicio', patente + ' · ' + ot.id);
  return { ot: ot.id, porCubrir: _afectadas(umbrales(), feriados()).length };
}

/** Aplica el reemplazo y devuelve el texto para avisar al nuevo conductor. */
function _reemplazar(a, patente, conductor, u, correo) {
  var v = buscar('Flota', 'patente', patente), c = buscar('Conductores', 'nombre', conductor);
  if (!v || v.estado !== 'Operativa' || !c || c.activo === 'No') throw new Error('Elija un vehículo operativo y un conductor activo.');
  _opciones(a, u, feriados()).descartes.forEach(function (d) {
    if (d.quien === patente || d.quien === conductor) throw new Error(d.quien + ' no está disponible: ' + d.motivo + '.');
  });
  var lic = _licencia(c, v, a.fecha);
  if (lic && lic.bloquea) throw new Error(lic.texto + '.');
  var cuando = fechaLarga(a.fecha) + ', de ' + aHora(a.ini) + ' a ' + aHora(a.fin);
  if (a.tipo === 'bloque') {
    if (a.idReemplazo) actualizar('Reemplazos', 'id', a.idReemplazo, { conductor: conductor, patente: patente, creadoPor: correo });
    else agregar('Reemplazos', { fecha: a.fecha, bloque: a.bloque, unidad: a.unidad, titular: a.titular, conductor: conductor, patente: patente, creadoPor: correo });
  } else {
    var s = buscar('Solicitudes', 'id', a.clave);
    // Los borradores anteriores nombran al conductor o vehículo que ya no va
    String(s.documentos || '').split(/,\s*/).forEach(function (id) { if (id && buscar('Documentos', 'id', id)) actualizar('Documentos', 'id', id, { estado: 'Anulado' }); });
    s = actualizar('Solicitudes', 'id', a.clave, { patente: patente, conductor: conductor, documentos: '' });
    try {
      actualizar('Solicitudes', 'id', a.clave, { documentos: documentosAlAprobar(s, v, c).map(function (d) { return d.id; }).join(', ') });
    } catch (e) {
      registrar('Error al generar documentos', a.clave + ' · ' + e.message);
    }
    avisar(s.correoSolicitante, 'Cambio en su salida ' + a.clave, '<p>Su salida del ' + esc(cuando) + ' a ' + esc(a.destino) + ' se mantiene, con un cambio: irá ' + esc(conductor) + ' en ' + esc(v.tipo) + ' ' + esc(patente) + '.</p>');
    if (a.conductor !== conductor) avisar(correoConductor(a.conductor), 'Salida ' + a.clave + ' reasignada', '<p>La salida ' + esc(a.clave) + ' del ' + esc(cuando) + ' quedó a cargo de otro conductor.</p>');
  }
  registrar('Reemplazo', a.clave + ' · ' + patente + ' · ' + conductor);
  return cuando + ': ' + a.unidad + (a.destino ? ', ' + a.destino + ' (' + a.clave + ')' : '') + ', en ' + patente;
}

function _avisarReemplazos(porConductor) {
  for (var n in porConductor) avisar(correoConductor(n), 'Salidas que debe cubrir', '<p>Coordinación le asignó estas salidas:</p><p>' + porConductor[n].map(esc).join('<br>') + '</p>');
}

function api_reemplazar(clave, patente, conductor) {
  var us = exigir(COORD), u = umbrales();
  var a = _afectadas(u, feriados()).filter(function (x) { return x.clave === clave; })[0];
  if (!a) throw new Error('Esta salida ya no necesita reemplazo. Actualice la página.');
  var aviso = {};
  aviso[conductor] = [_reemplazar(a, patente, conductor, u, us.correo)];
  _avisarReemplazos(aviso);
  return true;
}

/** Cubre con la mejor opción todo lo que puede resolverse con licencia comprobada y sin mover otro programa ni exceder horas o descanso. */
function api_cubrirTodo() {
  var us = exigir(COORD), u = umbrales(), fer = feriados(), avisos = {}, hechas = 0;
  var lista = _afectadas(u, fer);
  // Primero las salidas aprobadas, que ya están comprometidas con un solicitante; después los programas habituales
  lista.filter(function (a) { return a.tipo === 'salida'; }).concat(lista.filter(function (a) { return a.tipo === 'bloque'; })).forEach(function (a) {
    var o = _opciones(a, u, fer).opciones.filter(function (x) { return !x.objecion && x.licenciaOk; })[0];
    if (!o) return;
    (avisos[o.conductor] = avisos[o.conductor] || []).push(_reemplazar(a, o.patente, o.conductor, u, us.correo));
    hechas++;
  });
  _avisarReemplazos(avisos);
  return { hechas: hechas, quedan: lista.length - hechas };
}

/** Deshace el reemplazo de un bloque: vuelve a su conductor titular. */
function api_quitarReemplazo(id) {
  exigir(COORD);
  var r = eliminar('Reemplazos', id);
  registrar('Reemplazo deshecho', id + ' · ' + r.unidad + ' · ' + r.conductor);
  avisar(correoConductor(r.conductor), 'Ya no debe cubrir ' + r.unidad, '<p>El reemplazo del ' + esc(fechaLarga(fechaDe(r.fecha))) + ' (' + esc(String(r.bloque).toLowerCase()) + ', ' + esc(r.unidad) + ') quedó sin efecto.</p>');
  return true;
}
