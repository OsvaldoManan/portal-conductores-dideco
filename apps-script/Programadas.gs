/** Reglas programadas: 9 y 13 (diaria 07:00), 10 (lunes 08:00), 6, 7 y 11 (primer día hábil del mes). */

/** Regla 9 y resumen diario a coordinación. */
function diaria() {
  var u = umbrales(), hoy = soloFecha(new Date());
  var lineas = [];
  leer('Flota').forEach(function (v) {
    if (v.estado === 'De baja') return;
    var ve = _vencimientosVehiculo(v, u);
    if (ve.estado === 'Vencido' || ve.estado === 'Vence pronto') lineas.push('<b>' + esc(v.patente) + '</b>: ' + esc(ve.detalle) + (ve.bloquea ? ' · asignación bloqueada' : ''));
    var m = _mantencionVehiculo(v, u);
    if (m.estado !== 'Al día' && m.estado !== 'Por registrar') lineas.push('<b>' + esc(v.patente) + '</b>: mantención ' + esc(m.estado.toLowerCase()));
  });
  leer('Conductores').forEach(function (c) {
    var lic = fechaDe(c.licenciaVence);
    if (c.activo !== 'No' && lic && diasEntre(hoy, lic) <= u.vencimientoAvisoDias) lineas.push('<b>' + esc(c.nombre) + '</b>: licencia ' + (diasEntre(hoy, lic) < 0 ? 'vencida' : 'vence en ' + diasEntre(hoy, lic) + ' días'));
  });
  var manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
  leer('Solicitudes').forEach(function (s) {
    var f = fechaDe(s.fecha);
    if (s.estado === 'Pendiente' && f && f <= manana) lineas.push('Solicitud <b>' + esc(s.id) + '</b> (' + esc(s.unidad) + ') del ' + Utilities.formatDate(f, ZONA, 'dd-MM') + ' sigue pendiente');
  });
  _afectadas(u, feriados()).forEach(function (a) {
    if (diasEntre(hoy, a.fecha) <= 2) lineas.push('<b>' + esc(a.unidad) + '</b>, ' + Utilities.formatDate(a.fecha, ZONA, 'dd-MM') + ' a las ' + aHora(a.ini) + ': ' + esc(a.motivo) + ', falta reemplazo');
  });
  if (lineas.length) avisar(correosCoordinacion(), 'Alertas del día · ' + Utilities.formatDate(hoy, ZONA, 'dd-MM-yyyy'), '<p>' + lineas.join('<br>') + '</p>');
  return lineas.length;
}

/** Regla 10: cada conductor recibe su programa de la semana. */
function semanal() {
  var hoy = soloFecha(new Date());
  var lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - ((hoy.getDay() + 6) % 7));
  var nombres = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  var fer = feriados(), u = umbrales(), ausencias = _ausencias(), sols = leer('Solicitudes');
  var enviados = 0;
  leer('Conductores').forEach(function (c) {
    if (c.activo === 'No' || !c.correo) return;
    var filas = [];
    for (var i = 0; i < 7; i++) {
      var f = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
      var iso = isoFecha(f), items = [];
      if (ausenciaEn(ausencias, c.nombre, f, { ini: 0, fin: 1440 }, u)) items.push('Ausencia registrada');
      _bloquesDia(f, u, fer).forEach(function (b) {
        if (b.conductor === c.nombre && !(b.problema && b.problema.tipo === 'conductor')) items.push(b.bloque + ': ' + b.unidad + (b.titular !== c.nombre ? ' (reemplaza a ' + b.titular + ', en ' + b.patente + ')' : ''));
      });
      sols.forEach(function (s) {
        if (s.conductor === c.nombre && s.estado === 'Aprobada' && isoFecha(fechaDe(s.fecha)) === iso) items.push(horaTexto(s.salida) + '–' + horaTexto(s.regreso) + ': ' + s.unidad + ', ' + s.destino + ' (' + s.patente + ')');
      });
      if (items.length) filas.push('<tr><td style="padding:4px 12px 4px 0;vertical-align:top"><b>' + nombres[i] + ' ' + f.getDate() + '</b></td><td style="padding:4px 0">' + items.map(esc).join('<br>') + '</td></tr>');
    }
    if (!filas.length) return;
    if (avisar(c.correo, 'Su programa de la semana · desde el ' + Utilities.formatDate(lunes, ZONA, 'dd-MM'),
      '<p>Hola ' + esc(String(c.nombre).split(' ')[0]) + ', este es su programa de la semana:</p><table style="border-collapse:collapse">' + filas.join('') + '</table>')) enviados++;
  });
  registrar('Calendarización semanal enviada', enviados + ' conductores');
  return enviados;
}

function _primerDiaHabil(y, m) {
  var fer = feriados();
  var f = new Date(y, m, 1);
  while (esFeriadoOFinde(f, fer)) f = new Date(y, m, f.getDate() + 1);
  return f;
}

function mensualSiCorresponde() {
  var hoy = soloFecha(new Date());
  if (isoFecha(_primerDiaHabil(hoy.getFullYear(), hoy.getMonth())) !== isoFecha(hoy)) return;
  mensual(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1));
}

/**
 * Reglas 6, 7 y 11 del mes indicado (por defecto, el mes anterior):
 * bitácora por conductor, memorándum de bitácoras, memorándum de horas extras y devolución de TAG.
 */
function mensual(inicioMes) {
  if (!(inicioMes instanceof Date)) { var h = new Date(); inicioMes = new Date(h.getFullYear(), h.getMonth() - 1, 1); }
  var mes = { y: inicioMes.getFullYear(), m: inicioMes.getMonth() };
  var etiqueta = nombreMes(mes.m) + ' de ' + mes.y;
  var u = umbrales(), fer = feriados();
  var hoy = soloFecha(new Date());
  var fechaMemo = hoy.getDate() + ' de ' + nombreMes(hoy.getMonth()) + ' de ' + hoy.getFullYear();
  var viajes = leer('Viajes').filter(function (v) { return v.estado === 'Cerrado' && _enMes(v.fecha, mes); })
    .sort(function (a, b) { return fechaDe(a.fecha) - fechaDe(b.fecha) || String(a.horaSalida).localeCompare(String(b.horaSalida)); });
  var docs = [];
  var base = { fecha: fechaMemo, mes: etiqueta, daf: u.dafNombre, dafCargo: u.dafCargo, director: u.directorNombre, iniciales: u.directorIniciales };
  var info = { fecha: hoy };

  // Bitácora de cada conductor (regla 5 consolidada)
  leer('Conductores').forEach(function (c) {
    var propios = viajes.filter(function (v) { return v.conductor === c.nombre; });
    if (!propios.length) return;
    var tabla = [['FECHA', 'VEHÍCULO', 'REQUERIMIENTO', 'HORARIO INICIO', 'HORARIO TÉRMINO', 'KM']].concat(propios.map(function (v) {
      return [Utilities.formatDate(fechaDe(v.fecha), ZONA, 'dd-MM-yyyy'), v.patente, v.unidad || v.motivo, horaTexto(v.horaSalida), horaTexto(v.horaLlegada), v.km];
    }));
    docs.push(generarDocumento('bitacora', 'Bitácora ' + c.nombre + ' · ' + etiqueta, {
      conductor: c.nombre, mes: etiqueta.toUpperCase(), tabla: tabla,
      pie: 'Generada por el Portal DIDECO con ' + propios.length + ' viajes cerrados en la app. Revise antes de firmar.'
    }, { referencia: c.nombre + ' · ' + etiqueta, reglas: '5', fecha: hoy }));
  });

  // Regla 6: memorándum de bitácoras a DAF
  var flota = leer('Flota');
  var lineas = flota.map(function (v) {
    var n = viajes.filter(function (x) { return x.patente === v.patente; }).length;
    return 'PATENTE ' + v.patente + (n ? ', Folio [N.º] a [N.º] (' + n + ' viajes)' : ', Vehículo sin movimiento.');
  });
  docs.push(generarDocumento('memo_bitacoras', 'Memo bitácoras a DAF · ' + etiqueta, _con(base, {
    lineas: lineas, pie: 'Borrador redactado por el Portal DIDECO, regla 6. Complete los folios con los de las bitácoras firmadas.'
  }), _con(info, { referencia: etiqueta, reglas: '6' })));

  // Regla 7: memorándum de horas extras a DAF
  var filasHoras = [['FUNCIONARIO', 'DIURNAS (h)', 'NOCTURNAS (h)', 'TOTAL (h)']];
  var nombres = [];
  leer('Conductores').forEach(function (c) {
    var hh = _horasConductor(c.nombre, mes, u, fer);
    if (!hh.diurnasMin && !hh.nocturnasMin) return;
    nombres.push(c.nombre);
    var d = Math.round(hh.diurnasMin / 6) / 10, n = Math.round(hh.nocturnasMin / 6) / 10;
    filasHoras.push([c.nombre, String(d).replace('.', ','), String(n).replace('.', ','), String(Math.round((d + n) * 10) / 10).replace('.', ',')]);
  });
  docs.push(generarDocumento('memo_horas', 'Memo horas extras a DAF · ' + etiqueta, _con(base, {
    lineas: nombres.length ? nombres : ['Sin horas extras registradas en el período.'], tabla: filasHoras,
    pie: 'Borrador redactado por el Portal DIDECO, regla 7. Horas nocturnas desde las ' + u.nocturnaDesde + ' y completas en sábados, domingos y festivos, según criterio por validar con Recursos Humanos.'
  }), _con(info, { referencia: etiqueta, reglas: '7' })));

  // Regla 11: vehículos sin movimiento con TAG asignado
  var sinMov = flota.filter(function (v) { return v.tag === 'Con TAG' && !viajes.some(function (x) { return x.patente === v.patente; }); });
  if (sinMov.length) {
    docs.push(generarDocumento('memo_tag', 'Memo devolución de TAG · ' + etiqueta, _con(base, {
      lineas: sinMov.map(function (v) { return 'PATENTE ' + v.patente + ', ' + v.tipo + ', ubicado en ' + v.ubicacion + '.'; }),
      pie: 'Borrador redactado por el Portal DIDECO, regla 11. Confirme que los vehículos no se usarán el mes siguiente.'
    }), _con(info, { referencia: etiqueta, reglas: '11' })));
  }

  registrar('Cierre de mes', etiqueta + ' · ' + docs.length + ' documentos');
  avisar(correosCoordinacion(), 'Cierre de ' + etiqueta + ': ' + docs.length + ' borradores listos',
    '<p>Se generaron los documentos del cierre de ' + esc(etiqueta) + '. Revíselos antes de enviarlos a firma:</p><p>' +
    docs.map(function (d) { return '<a href="' + d.url + '">' + esc(d.titulo) + '</a>'; }).join('<br>') + '</p>');
  return docs;
}

function _con(a, b) { var r = {}, k; for (k in a) r[k] = a[k]; for (k in b) r[k] = b[k]; return r; }
