/**
 * Aplicación web y funciones llamadas desde el navegador con google.script.run.
 * Cada función verifica el perfil antes de leer o escribir.
 */

// Valores literales: Apps Script carga los archivos en orden y Config.gs puede cargarse después.
var COORD = ['Coordinación'];
var LECTURA = ['Coordinación', 'Dirección'];
var CONDUCTOR = ['Conductor', 'Coordinación'];

function doGet() {
  // No lee la planilla: la página aparece de inmediato y pide sus datos en una sola llamada (api_arranque)
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle(NOMBRE_PORTAL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setFaviconUrl('https://www.gstatic.com/images/icons/material/system/2x/directions_car_black_48dp.png');
}

function incluir(nombre) { return HtmlService.createHtmlOutputFromFile(nombre).getContent(); }

// ---------- Utilidades internas ----------

function _hoy() { return soloFecha(new Date()); }
function _mesDe(iso) { var m = /^(\d{4})-(\d{2})/.exec(iso || ''); var h = new Date(); return m ? { y: +m[1], m: +m[2] - 1 } : { y: h.getFullYear(), m: h.getMonth() }; }
function _enMes(fecha, mes) { var f = fechaDe(fecha); return f && f.getFullYear() === mes.y && f.getMonth() === mes.m; }
function _si(v) { return v === true || v === 'Sí' || v === 'Si' || v === 'si' || v === 'sí'; }

function _solParaLogica(s) {
  return { fecha: fechaDe(s.fecha), salida: horaTexto(s.salida), regreso: horaTexto(s.regreso), fueraComuna: _si(s.fueraComuna),
    pasajeros: +s.pasajeros || 0, acompanantes: +s.acompanantes || 0 };
}

/** Vencimientos a la fecha indicada (hoy si se omite). */
function _vencimientosVehiculo(v, u, fecha) {
  return estadoVencimientos({ revision: fechaDe(v.revisionVence), soap: fechaDe(v.soapVence), permiso: fechaDe(v.permisoVence) }, fecha || _hoy(), u.vencimientoAvisoDias);
}

function _mantencionVehiculo(v, u) {
  return estadoMantencion({ kmActual: v.kmActual === '' ? null : +v.kmActual, kmUltima: v.kmUltimaMantencion === '' ? null : +v.kmUltimaMantencion,
    fechaUltima: fechaDe(v.fechaUltimaMantencion) }, u, _hoy());
}

/** Minutos extra usados (jornadas) y comprometidos (salidas aprobadas sin realizar) de un conductor en un mes. */
function _horasConductor(nombre, mes, u, fer) {
  var r = { diurnasMin: 0, nocturnasMin: 0, compDiurnasMin: 0, compNocturnasMin: 0 };
  leer('Jornadas').forEach(function (j) {
    if (j.conductor !== nombre || !_enMes(j.fecha, mes)) return;
    r.diurnasMin += +j.diurnasMin || 0;
    r.nocturnasMin += +j.nocturnasMin || 0;
  });
  var hoy = _hoy();
  leer('Solicitudes').forEach(function (s) {
    if (s.conductor !== nombre || s.estado !== 'Aprobada' || !_enMes(s.fecha, mes) || fechaDe(s.fecha) < hoy) return;
    var h = horasExtras({ fecha: fechaDe(s.fecha), entrada: horaTexto(s.salida), salida: horaTexto(s.regreso), colacionMin: 0 }, u, fer);
    r.compDiurnasMin += h.diurnasMin;
    r.compNocturnasMin += h.nocturnasMin;
  });
  var c = buscar('Conductores', 'nombre', nombre) || {};
  r.topeDiurnas = c.topeDiurnas === '' ? null : +c.topeDiurnas;
  r.topeNocturnas = c.topeNocturnas === '' ? null : +c.topeNocturnas;
  var ed = estadoHoras({ usadas: r.diurnasMin / 60, comprometidas: r.compDiurnasMin / 60, tope: r.topeDiurnas }, u.topeAlerta);
  var en = estadoHoras({ usadas: r.nocturnasMin / 60, comprometidas: r.compNocturnasMin / 60, tope: r.topeNocturnas }, u.topeAlerta);
  var orden = ['Por registrar', 'Dentro del tope', 'Sobre el umbral', 'Supera el tope'];
  r.estado = orden[Math.max(orden.indexOf(ed), orden.indexOf(en))];
  r.estadoDiurnas = ed; r.estadoNocturnas = en;
  return r;
}

/** Fin de la última jornada o salida del conductor en los días anteriores a un momento dado (descanso entre jornadas). */
function _ultimoTermino(nombre, antesDe, excluirId) {
  var ultimo = null;
  function considerar(fecha, hora) {
    var f = fechaDe(fecha), m = aMinutos(horaTexto(hora));
    if (!f || isNaN(m) || isoFecha(f) === isoFecha(antesDe)) return;
    var t = new Date(f.getFullYear(), f.getMonth(), f.getDate(), 0, m);
    if (t <= antesDe && (!ultimo || t > ultimo)) ultimo = t;
  }
  leer('Jornadas').forEach(function (j) { if (j.conductor === nombre && j.salida) considerar(j.fecha, j.salida); });
  leer('Solicitudes').forEach(function (s) {
    if (s.conductor === nombre && s.estado === 'Aprobada' && s.id !== excluirId) considerar(s.fecha, s.regreso);
  });
  // Solo cuenta si fue el día anterior
  if (ultimo && (antesDe - ultimo) > 36 * 3600000) return null;
  return ultimo;
}

function unidades() {
  var base = ['Social', 'Social Tribunal', 'Programa Familia', 'Vínculos', 'RSH', 'PRILAX', 'OLN', 'Adulto Mayor', 'SENDA',
    'Desarrollo Económico', 'Discapacidad', 'Turismo', 'Vivienda', 'Departamento Social', 'Dirección DIDECO'];
  leer('Calendarizacion').forEach(function (c) { if (base.indexOf(c.unidad) < 0) base.push(c.unidad); });
  return base.sort();
}

// ---------- Sesión ----------

function api_sesion() {
  var u = usuarioActual();
  var um = umbrales();
  return paraCliente({ usuario: u, unidades: unidades(), hoy: _hoy(), anticipacionDias: um.anticipacionDias, logo: LOGO_ESCUDO_COLOR, logoContigo: LOGO_CONTIGO_COLOR });
}

/**
 * Todo lo que necesita la primera pantalla, en una sola llamada. Cada llamada aparte espera a la anterior
 * y vuelve a leer la planilla. datos: respuestas ya listas, por nombre de función (ver llamar en Cliente.html).
 */
function api_arranque() {
  var s = api_sesion(), datos = {}, p = s.usuario.perfil;
  if (LECTURA.indexOf(p) >= 0) datos = { api_flota: api_flota(), api_conductores: api_conductores(), api_inicio: api_inicio() };
  else if (p === PERFILES.CONDUCTOR) {
    try { datos.api_hoy = api_hoy(); } catch (e) { /* la app lo pide de nuevo y muestra el motivo */ }
  }
  return { sesion: s, datos: datos };
}

// ---------- Solicitantes ----------

function api_crearSolicitud(f) {
  var u = usuarioActual();
  if (!correoActual()) throw new Error('No se pudo identificar su cuenta.');
  ['unidad', 'motivo', 'destino', 'fecha', 'salida', 'regreso'].forEach(function (k) {
    if (!String(f[k] || '').trim()) throw new Error('Complete el campo ' + k + '.');
  });
  var sol = { fecha: fechaDe(f.fecha), salida: f.salida, regreso: f.regreso, fueraComuna: _si(f.fueraComuna),
    pasajeros: +f.pasajeros || 0, acompanantes: +f.acompanantes || 0 };
  var error = validarSolicitud(sol);
  if (error) throw new Error(error);
  if (sol.fecha < _hoy()) throw new Error('La fecha de salida ya pasó.');
  if (sol.pasajeros < 0 || sol.pasajeros > 60) throw new Error('Revise el número de pasajeros.');
  var avisos = avisosSolicitud(sol, { hoy: _hoy(), capacidad: null, umbrales: umbrales() });
  var nueva = agregar('Solicitudes', {
    recibida: new Date(), solicitante: String(f.solicitante || u.nombre).trim(), correoSolicitante: u.correo,
    unidad: f.unidad, motivo: String(f.motivo).trim(), destino: String(f.destino).trim(), fueraComuna: sol.fueraComuna ? 'Sí' : 'No',
    fecha: sol.fecha, salida: f.salida, regreso: f.regreso, pasajeros: sol.pasajeros, acompanantes: sol.acompanantes,
    estado: 'Pendiente', avisos: avisos.map(function (a) { return a.texto; }).join(' | ')
  });
  registrar('Solicitud recibida', nueva.id + ' · ' + nueva.unidad + ' · ' + nueva.destino);
  avisar(u.correo, 'Solicitud ' + nueva.id + ' recibida',
    '<p>Recibimos su solicitud de vehículo <b>' + nueva.id + '</b> para el ' + esc(fechaLarga(sol.fecha)) + ', de ' + esc(f.salida) + ' a ' + esc(f.regreso) +
    ', con destino ' + esc(nueva.destino) + '.</p>' +
    (avisos.length ? '<p><b>Observaciones:</b><br>' + avisos.map(function (a) { return esc(a.texto); }).join('<br>') + '</p>' : '') +
    '<p>Le avisaremos cuando la coordinación la resuelva.</p>');
  avisar(correosCoordinacion(), 'Nueva solicitud ' + nueva.id + ' · ' + nueva.unidad,
    '<p><b>' + esc(nueva.solicitante) + '</b> (' + esc(nueva.unidad) + ') pide vehículo para el ' + esc(fechaLarga(sol.fecha)) + ', ' + esc(f.salida) + ' a ' + esc(f.regreso) +
    ', destino ' + esc(nueva.destino) + '. Motivo: ' + esc(nueva.motivo) + '.</p>' +
    (avisos.length ? '<p style="color:#9a3412">' + avisos.map(function (a) { return esc(a.texto); }).join('<br>') + '</p>' : ''));
  return paraCliente({ solicitud: nueva, avisos: avisos });
}

function api_misSolicitudes() {
  var correo = correoActual();
  return paraCliente(leer('Solicitudes').filter(function (s) { return String(s.correoSolicitante).toLowerCase() === correo; })
    .sort(function (a, b) { return String(b.id).localeCompare(String(a.id)); }));
}

function api_cancelarSolicitud(id) {
  var s = buscar('Solicitudes', 'id', id);
  if (!s) throw new Error('No existe la solicitud ' + id + '.');
  var u = usuarioActual();
  if (String(s.correoSolicitante).toLowerCase() !== u.correo && u.perfil !== PERFILES.COORDINACION) throw new Error('Sin permiso para esta acción.');
  if (s.estado !== 'Pendiente' && s.estado !== 'Aprobada') throw new Error('La solicitud ya está ' + s.estado.toLowerCase() + '.');
  actualizar('Solicitudes', 'id', id, { estado: 'Cancelada', resueltaPor: u.correo, resueltaEl: new Date() });
  registrar('Solicitud cancelada', id);
  if (s.estado === 'Aprobada') {
    avisar(correosCoordinacion().concat([correoConductor(s.conductor)]), 'Solicitud ' + id + ' cancelada',
      '<p>La salida ' + id + ' del ' + esc(fechaLarga(fechaDe(s.fecha))) + ' a ' + esc(s.destino) + ' fue cancelada por el solicitante. Anule los documentos asociados.</p>');
  }
  return true;
}

// ---------- Coordinación: inicio y solicitudes ----------

function api_inicio() {
  exigir(LECTURA);
  var u = umbrales(), fer = feriados(), hoy = _hoy(), mes = { y: hoy.getFullYear(), m: hoy.getMonth() };
  var alertas = [];
  var pendientes = leer('Solicitudes').filter(function (s) { return s.estado === 'Pendiente'; });
  pendientes.forEach(function (s) {
    var dias = diasEntre(hoy, fechaDe(s.fecha));
    if (dias <= 1) alertas.push({ nivel: 'alta', modulo: 'solicitudes', texto: 'Solicitud ' + s.id + ' (' + s.unidad + ') sale ' + (dias <= 0 ? 'hoy' : 'mañana') + ' y está pendiente.' });
  });
  leer('Flota').forEach(function (v) {
    if (v.estado === 'De baja') return;
    var ve = _vencimientosVehiculo(v, u);
    if (ve.estado === 'Vencido') alertas.push({ nivel: 'alta', modulo: 'flota', texto: v.patente + ': ' + ve.detalle + '. Asignación bloqueada.' });
    else if (ve.estado === 'Vence pronto') alertas.push({ nivel: 'media', modulo: 'flota', texto: v.patente + ': ' + ve.detalle + '.' });
    var m = _mantencionVehiculo(v, u);
    if (m.estado !== 'Al día' && m.estado !== 'Por registrar') alertas.push({ nivel: m.estado.indexOf('Vencida') === 0 ? 'alta' : 'media', modulo: 'mantencion', texto: v.patente + ': mantención ' + m.estado.toLowerCase() + '.' });
  });
  leer('Conductores').forEach(function (c) {
    if (c.activo === 'No') return;
    var h = _horasConductor(c.nombre, mes, u, fer);
    if (h.estado === 'Sobre el umbral' || h.estado === 'Supera el tope') alertas.push({ nivel: h.estado === 'Supera el tope' ? 'alta' : 'media', modulo: 'horas', texto: c.nombre + ': horas extras ' + h.estado.toLowerCase() + '.' });
    var lic = fechaDe(c.licenciaVence);
    if (lic && diasEntre(hoy, lic) <= u.vencimientoAvisoDias) alertas.push({ nivel: diasEntre(hoy, lic) < 0 ? 'alta' : 'media', modulo: 'conductores', texto: c.nombre + ': licencia ' + (diasEntre(hoy, lic) < 0 ? 'vencida' : 'vence en ' + diasEntre(hoy, lic) + ' días') + '.' });
  });
  var fichas = leer('Envios_ficha').filter(function (e) { return e.estado === 'Por revisar'; });
  if (fichas.length) alertas.push({ nivel: 'media', modulo: 'conductores', texto: fichas.length === 1 ? fichas[0].conductor + ' envió sus datos y espera la revisión de Coordinación.' : fichas.length + ' conductores enviaron sus datos y esperan la revisión de Coordinación.' });
  var sinClase = leer('Flota').filter(function (v) { return v.estado === 'Operativa' && !limpiarClases(v.licenciaRequerida); }).length;
  if (sinClase) alertas.push({ nivel: 'media', modulo: 'flota', texto: 'Falta registrar qué licencia exige' + (sinClase === 1 ? ' 1 vehículo.' : 'n ' + sinClase + ' vehículos.') + ' Sin ese dato el portal no puede comparar.' });
  var ots = leer('Ordenes_trabajo').filter(function (o) { return o.estado !== 'Cerrada'; });
  var enCurso = leer('Viajes').filter(function (v) { return v.estado === 'En curso'; });
  var borradores = leer('Documentos').filter(function (d) { return d.estado === 'Borrador'; });
  var hoyIso = isoFecha(hoy);
  var salidasHoy = leer('Solicitudes').filter(function (s) { return s.estado === 'Aprobada' && isoFecha(fechaDe(s.fecha)) === hoyIso; });
  var kmMes = 0;
  leer('Viajes').forEach(function (v) { if (_enMes(v.fecha, mes)) kmMes += +v.km || 0; });
  // Indicadores del diseño: disponibilidad, mantención por programar, revisiones por confirmar
  var flota = leer('Flota').filter(function (v) { return v.estado !== 'De baja'; });
  var operativas = flota.filter(function (v) { return v.estado === 'Operativa'; });
  var mantProgramar = operativas.filter(function (v) { var m = _mantencionVehiculo(v, u).estado; return m !== 'Al día' && m !== 'Por registrar'; }).length;
  var revisiones = operativas.filter(function (v) { var e = _vencimientosVehiculo(v, u).estado; return e === 'Vencido' || e === 'Vence pronto'; }).length;
  // Salidas de hoy según la calendarización (con el vehículo habitual de cada conductor)
  var hoyCal = _bloquesDia(hoy, u, fer);
  var porCubrir = _afectadas(u, fer);
  if (porCubrir.length) alertas.push({ nivel: diasEntre(hoy, porCubrir[0].fecha) <= 1 ? 'alta' : 'media', modulo: 'reemplazos',
    texto: (porCubrir.length === 1 ? 'Hay 1 salida' : 'Hay ' + porCubrir.length + ' salidas') + ' sin conductor o vehículo disponible. La primera es el ' + fechaLarga(porCubrir[0].fecha).toLowerCase() + '.' });
  return paraCliente({
    alertas: alertas.sort(function (a, b) { return a.nivel === b.nivel ? 0 : a.nivel === 'alta' ? -1 : 1; }),
    cifras: { pendientes: pendientes.length, salidasHoy: salidasHoy.length, enCurso: enCurso.length, otAbiertas: ots.length, borradores: borradores.length, kmMes: kmMes,
      flota: flota.length, operativas: operativas.length, mantProgramar: mantProgramar, revisiones: revisiones, alertasHoras: _alertasHoras().alertas.length, reemplazos: porCubrir.length, fichas: fichas.length },
    salidasHoy: salidasHoy, enCurso: enCurso, hoyCal: hoyCal, linea: _linea(hoy), hitos: _hitos(hoy, fer, u)
  });
}

/** Próximos hitos automáticos: permisos de fin de semana, envío semanal, festivos y cierre de mes. */
function _hitos(hoy, fer, u) {
  var h = [], DIA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function et(f, hora) { return DIA[f.getDay()] + ' ' + f.getDate() + (f.getMonth() !== hoy.getMonth() ? ' ' + MES[f.getMonth()] : '') + (hora ? ' · ' + hora : ''); }
  function mas(n) { return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n); }
  var vie = mas((5 - hoy.getDay() + 7) % 7);
  var desde = aHora(aMinutos(u.viernesFindeDesde) + 1);
  h.push({ cuando: et(vie, desde), orden: vie.getTime(), texto: 'Comienza el horario de fin de semana. Los permisos de circulación pendientes quedan listos para firma.' });
  var lun = mas(((1 - hoy.getDay() + 7) % 7) || 7);
  h.push({ cuando: et(lun, '08:00'), orden: lun.getTime(), texto: 'Se envía a cada conductor su calendarización de la semana por correo institucional.' });
  leer('Feriados').forEach(function (f) {
    var d = fechaDe(f.fecha);
    if (d && d >= hoy && diasEntre(hoy, d) <= 30) h.push({ cuando: et(d), orden: d.getTime(), texto: f.nombre + ', festivo. Toda salida requiere permiso de circulación.' });
  });
  var p = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
  while (esFeriadoOFinde(p, fer)) p.setDate(p.getDate() + 1);
  h.push({ cuando: et(p), orden: p.getTime(), texto: 'Primer día hábil de ' + nombreMes(p.getMonth()) + '. Se redactan el memo de bitácoras y el reporte de horas extras de ' + nombreMes(hoy.getMonth()) + ' para DAF.' });
  return h.sort(function (a, b) { return a.orden - b.orden; }).slice(0, 5);
}

/** Horas que exigirán las salidas en cola y las alertas que generan (reglas 8 y 15). */
function _alertasHoras() {
  var u = umbrales(), fer = feriados(), hoy = _hoy();
  var alertas = [], tabla = [];
  leer('Solicitudes').forEach(function (s) {
    if ((s.estado !== 'Pendiente' && s.estado !== 'Aprobada') || !fechaDe(s.fecha) || fechaDe(s.fecha) < hoy) return;
    var sol = _solParaLogica(s);
    var dur = (aMinutos(sol.regreso) - aMinutos(sol.salida)) / 60;
    var ex = horasExtras({ fecha: sol.fecha, entrada: sol.salida, salida: sol.regreso, colacionMin: 0 }, u, fer);
    var personas = 1 + (+s.acompanantes || 0);
    tabla.push({ id: s.id, estado: s.estado, conductor: s.conductor || '', fecha: isoFecha(sol.fecha), salida: sol.salida, regreso: sol.regreso,
      duracionH: dur, diurnasMin: ex.diurnasMin, nocturnasMin: ex.nocturnasMin, acompanantes: +s.acompanantes || 0, personaMin: (ex.diurnasMin + ex.nocturnasMin) * personas });
    if (dur > u.salidaMaxH) alertas.push({ nivel: 'media', regla: 15, id: s.id, titulo: s.id + ' · salida de ' + dur + ' horas', texto: 'Supera el máximo de ' + u.salidaMaxH + ' horas. Considere relevo o segundo conductor.' });
    if (s.conductor) {
      var inicio = new Date(sol.fecha.getFullYear(), sol.fecha.getMonth(), sol.fecha.getDate(), 0, aMinutos(sol.salida));
      var ult = _ultimoTermino(s.conductor, inicio, s.id);
      if (ult) {
        var desc = (inicio - ult) / 3600000;
        if (desc < u.descansoH) alertas.push({ nivel: 'alta', regla: 15, id: s.id, titulo: s.id + ' · descanso insuficiente', texto: s.conductor + ' tendría ' + Math.max(0, Math.round(desc * 10) / 10) + ' horas de descanso, bajo el mínimo de ' + u.descansoH + '.' });
      }
    }
  });
  leer('Conductores').forEach(function (c) {
    if (c.activo === 'No') return;
    var h = _horasConductor(c.nombre, { y: hoy.getFullYear(), m: hoy.getMonth() }, u, fer);
    if (h.estado === 'Sobre el umbral' || h.estado === 'Supera el tope') alertas.push({ nivel: h.estado === 'Supera el tope' ? 'alta' : 'media', regla: 8, titulo: c.nombre + ' · ' + h.estado.toLowerCase(), texto: 'Horas usadas más comprometidas del mes frente al tope autorizado. Sugiera otro conductor o tiempo compensado.' });
  });
  return { alertas: alertas, tabla: tabla.sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0; }) };
}

function api_alertasHoras() {
  exigir(LECTURA);
  var u = umbrales(), r = _alertasHoras();
  r.umbrales = { topeAlerta: u.topeAlerta, descansoH: u.descansoH, salidaMaxH: u.salidaMaxH, jornadaFinLunJue: u.jornadaFinLunJue, nocturnaDesde: u.nocturnaDesde };
  return paraCliente(r);
}

function api_solicitudes() {
  exigir(LECTURA);
  return paraCliente(leer('Solicitudes').slice().sort(function (a, b) {
    var orden = { Pendiente: 0, Aprobada: 1, Realizada: 2, Rechazada: 3, Cancelada: 4 };
    var d = (orden[a.estado] || 0) - (orden[b.estado] || 0);
    return d !== 0 ? d : String(b.id).localeCompare(String(a.id));
  }));
}

/** Horas del conductor en el mes de la salida, sumando las que esta exigiría (nocturnas si las tiene, o diurnas). */
function _horasConSalida(conductor, sol, u, fer) {
  var h = _horasConductor(conductor, { y: sol.fecha.getFullYear(), m: sol.fecha.getMonth() }, u, fer);
  var extra = horasExtras({ fecha: sol.fecha, entrada: sol.salida, salida: sol.regreso, colacionMin: 0 }, u, fer);
  return extra.nocturnasMin > 0
    ? { usadas: h.nocturnasMin / 60, comprometidas: (h.compNocturnasMin + extra.nocturnasMin) / 60, tope: h.topeNocturnas }
    : { usadas: h.diurnasMin / 60, comprometidas: (h.compDiurnasMin + extra.diurnasMin) / 60, tope: h.topeDiurnas };
}

/**
 * Lo programado en un día: bloques de la calendarización y salidas aprobadas, con su horario en minutos.
 * problema: por qué no puede hacerse tal como está (conductor ausente, licencia que no sirve o vehículo fuera de servicio), o null.
 */
function _ocupacionDia(fecha, u, fer) {
  var iso = isoFecha(fecha), hoy = _hoy();
  var items = _bloquesDia(fecha, u, fer).map(function (b) {
    return { clave: b.clave, tipo: 'bloque', patente: b.patente, conductor: b.conductor, titular: b.titular, unidad: b.unidad, ini: b.ini, fin: b.fin,
      texto: b.unidad + ' (' + b.bloque.toLowerCase() + ')', problema: b.problema };
  });
  leer('Solicitudes').forEach(function (s) {
    if ((s.estado !== 'Aprobada' && s.estado !== 'Realizada') || isoFecha(fechaDe(s.fecha)) !== iso) return;
    var tramo = { ini: aMinutos(horaTexto(s.salida)), fin: aMinutos(horaTexto(s.regreso)) };
    items.push({ clave: s.id, tipo: 'salida', patente: s.patente, conductor: s.conductor, unidad: s.unidad, ini: tramo.ini, fin: tramo.fin,
      texto: 'la salida ' + s.id, id: s.id, destino: s.destino, estado: s.estado,
      problema: s.estado === 'Aprobada' && fecha >= hoy ? _problema(s.conductor, s.patente, fecha, tramo, u) : null });
  });
  return items;
}

/** Lo que de verdad ocupa a cada uno: un conductor ausente no ocupa su vehículo, y uno fuera de servicio no ocupa al suyo. */
function _ocupando(items) {
  return items.filter(function (x) { return x.tipo !== 'bloque' || !x.problema || x.problema.tipo !== 'conductor'; });
}

/** Línea de tiempo de un día: una fila por vehículo operativo, pendientes sin asignar y choques. */
function _linea(fecha) {
  var u = umbrales(), fer = feriados(), iso = isoFecha(fecha);
  var items = _ocupacionDia(fecha, u, fer);
  var choques = choquesDelDia(_ocupando(items));
  leer('Viajes').forEach(function (v) {
    if (v.estado !== 'En curso' || isoFecha(fechaDe(v.fecha)) !== iso) return;
    items.push({ clave: v.id, tipo: 'viaje', patente: v.patente, conductor: v.conductor, unidad: v.unidad, destino: v.destino, ini: aMinutos(horaTexto(v.horaSalida)), fin: null, texto: 'En ruta' });
  });
  var pendientes = leer('Solicitudes').filter(function (s) { return s.estado === 'Pendiente' && isoFecha(fechaDe(s.fecha)) === iso; }).map(function (s) {
    return { clave: s.id, tipo: 'pendiente', id: s.id, patente: '', conductor: '', unidad: s.unidad, destino: s.destino, ini: aMinutos(horaTexto(s.salida)), fin: aMinutos(horaTexto(s.regreso)), texto: s.id };
  });
  var habitual = {};
  leer('Conductores').forEach(function (c) { if (c.activo !== 'No' && c.patenteHabitual) habitual[c.patenteHabitual] = c.nombre; });
  var usadas = {};
  items.forEach(function (i) { usadas[i.patente] = true; });
  var flota = leer('Flota').filter(function (v) { return v.estado !== 'De baja'; });
  return {
    fecha: iso, hoy: iso === isoFecha(_hoy()), feriado: fer.indexOf(iso) >= 0, items: items, pendientes: pendientes, choques: choques,
    vehiculos: flota.filter(function (v) { return v.estado === 'Operativa' || usadas[v.patente]; })
      .map(function (v) { return { patente: v.patente, tipo: v.tipo, conductor: habitual[v.patente] || '', bloqueado: _vencimientosVehiculo(v, u, fecha).bloquea }; }),
    fuera: flota.filter(function (v) { return v.estado !== 'Operativa' && !usadas[v.patente]; }).map(function (v) { return { patente: v.patente, estado: v.estado }; })
  };
}

function api_linea(fechaIso) {
  exigir(LECTURA);
  return paraCliente(_linea(fechaDe(fechaIso) || _hoy()));
}

/** Mejores combinaciones de vehículo y conductor para una solicitud pendiente, con sus razones. */
function api_sugerencias(id) {
  exigir(LECTURA);
  var s = buscar('Solicitudes', 'id', id);
  if (!s) throw new Error('No existe la solicitud ' + id + '.');
  var sol = _solParaLogica(s);
  sol.unidad = s.unidad;
  return paraCliente(_sugerir(sol, id, umbrales(), feriados()));
}

/** sol: como en _solParaLogica, más unidad. clave: la salida o bloque que se asigna, para no contarlo como ocupado. */
function _sugerir(sol, clave, u, fer) {
  var tramo = { ini: aMinutos(sol.salida), fin: aMinutos(sol.regreso) };
  var inicio = new Date(sol.fecha.getFullYear(), sol.fecha.getMonth(), sol.fecha.getDate(), 0, tramo.ini);
  var vehiculos = leer('Flota').map(function (v) {
    return { patente: v.patente, tipo: v.tipo, capacidad: v.capacidad === '' ? null : +v.capacidad, operativo: v.estado === 'Operativa',
      bloqueado: _vencimientosVehiculo(v, u, sol.fecha).bloquea, aceptadas: v.licenciaRequerida, mantencion: _mantencionVehiculo(v, u).estado };
  });
  var ausencias = _ausencias();
  var conductores = leer('Conductores').filter(function (c) { return c.activo !== 'No'; }).map(function (c) {
    return { nombre: c.nombre, patenteHabitual: c.patenteHabitual, clases: c.claseLicencia, vence: fechaDe(c.licenciaVence),
      ausente: !!ausenciaEn(ausencias, c.nombre, sol.fecha, tramo, u),
      horas: _horasConSalida(c.nombre, sol, u, fer), ultimoTermino: _ultimoTermino(c.nombre, inicio, clave) };
  });
  var ocupacion = _ocupando(_ocupacionDia(sol.fecha, u, fer)).filter(function (o) { return o.clave !== clave; });
  return sugerirAsignacion(sol, vehiculos, conductores, ocupacion, u);
}

/** Compara la licencia del conductor con la que exige el vehículo. v puede faltar. Ver revisarLicencia. */
function _licencia(c, v, fecha) {
  return c ? revisarLicencia({ nombre: c.nombre, clases: c.claseLicencia, vence: fechaDe(c.licenciaVence) }, v ? { patente: v.patente, aceptadas: v.licenciaRequerida } : null, fecha) : null;
}

/** Avisos al asignar un vehículo y conductor a una solicitud (reglas 8, 9, 14, 15). */
function api_avisosAsignacion(id, patente, conductor) {
  exigir(LECTURA);
  var s = buscar('Solicitudes', 'id', id);
  if (!s) throw new Error('No existe la solicitud ' + id + '.');
  var u = umbrales(), fer = feriados();
  var sol = _solParaLogica(s);
  var v = patente ? buscar('Flota', 'patente', patente) : null;
  var ctx = { hoy: fechaDe(s.recibida) || _hoy(), umbrales: u, capacidad: v ? (v.capacidad === '' ? null : +v.capacidad) : null };
  if (v) ctx.vehiculoBloqueado = _vencimientosVehiculo(v, u).bloquea;
  if (conductor) {
    ctx.horasConductor = _horasConSalida(conductor, sol, u, fer);
    var inicio = new Date(sol.fecha.getFullYear(), sol.fecha.getMonth(), sol.fecha.getDate(), 0, aMinutos(sol.salida));
    ctx.ultimoTerminoConductor = _ultimoTermino(conductor, inicio, id);
  }
  var avisos = avisosSolicitud(sol, ctx);
  // Conflicto: el conductor o el vehículo ya tienen otra salida aprobada que se cruza
  leer('Solicitudes').forEach(function (o) {
    if (o.id === id || o.estado !== 'Aprobada' || isoFecha(fechaDe(o.fecha)) !== isoFecha(sol.fecha)) return;
    var cruza = aMinutos(horaTexto(o.salida)) < aMinutos(sol.regreso) && aMinutos(horaTexto(o.regreso)) > aMinutos(sol.salida);
    if (!cruza) return;
    if (conductor && o.conductor === conductor) avisos.push({ codigo: 'cruce', regla: 14, texto: conductor + ' ya tiene la salida ' + o.id + ' en ese horario.' });
    if (patente && o.patente === patente) avisos.push({ codigo: 'cruce', regla: 14, texto: patente + ' ya está asignado a la salida ' + o.id + ' en ese horario.' });
  });
  if (conductor && ausenciaEn(_ausencias(), conductor, sol.fecha, { ini: aMinutos(sol.salida), fin: aMinutos(sol.regreso) }, u)) {
    avisos.push({ codigo: 'ausencia', texto: conductor + ' tiene una ausencia registrada en esa fecha.' });
  }
  var lic = conductor && _licencia(buscar('Conductores', 'nombre', conductor), v, sol.fecha);
  if (lic) avisos.unshift({ codigo: lic.bloquea ? 'licencia' : 'licencia-dato', texto: lic.texto + '.' });
  return paraCliente({ avisos: avisos, reglas: reglasAlAprobar(sol, fer, u) });
}

function api_resolverSolicitud(id, r) {
  var u = exigir(COORD);
  var s = buscar('Solicitudes', 'id', id);
  if (!s) throw new Error('No existe la solicitud ' + id + '.');
  if (s.estado !== 'Pendiente') throw new Error('La solicitud ya está ' + String(s.estado).toLowerCase() + '.');
  if (r.estado === 'Rechazada') {
    if (!String(r.motivoRechazo || '').trim()) throw new Error('Indique el motivo del rechazo.');
    actualizar('Solicitudes', 'id', id, { estado: 'Rechazada', motivoRechazo: r.motivoRechazo, resueltaPor: u.correo, resueltaEl: new Date() });
    registrar('Solicitud rechazada', id + ' · ' + r.motivoRechazo);
    avisar(s.correoSolicitante, 'Solicitud ' + id + ' rechazada',
      '<p>Su solicitud <b>' + id + '</b> a ' + esc(s.destino) + ' no pudo ser atendida.</p><p>Motivo: ' + esc(r.motivoRechazo) + '</p>');
    return paraCliente(buscar('Solicitudes', 'id', id));
  }
  if (r.estado !== 'Aprobada') throw new Error('Estado no válido.');
  if (!r.patente || !r.conductor) throw new Error('Asigne vehículo y conductor antes de aprobar.');
  var v = buscar('Flota', 'patente', r.patente);
  if (!v) throw new Error('No existe el vehículo ' + r.patente + '.');
  var c = buscar('Conductores', 'nombre', r.conductor);
  if (!c) throw new Error('No existe el conductor ' + r.conductor + '.');
  var um = umbrales();
  if (_vencimientosVehiculo(v, um).bloquea) throw new Error(r.patente + ' tiene documentos vencidos (regla 9). Asigne otro vehículo.');
  var check = api_avisosAsignacion(id, r.patente, r.conductor);
  var impide = check.avisos.filter(function (a) { return a.codigo === 'ausencia' || a.codigo === 'licencia'; })[0];
  if (impide) throw new Error(impide.texto + ' Asigne a otro conductor' + (impide.codigo === 'licencia' ? ' o vehículo.' : '.'));
  var anticipacion = check.avisos.some(function (a) { return a.codigo === 'anticipacion'; });
  if (anticipacion && !_si(s.vistoBuenoDirector) && !r.vistoBueno) {
    throw new Error('La solicitud tiene menos de 48 horas de anticipación: requiere visto bueno del Director (regla 14). Marque la casilla de visto bueno si ya lo tiene.');
  }
  var cambios = { estado: 'Aprobada', patente: r.patente, conductor: r.conductor, resueltaPor: u.correo, resueltaEl: new Date(),
    avisos: check.avisos.map(function (a) { return a.texto; }).join(' | '), reglas: check.reglas.join(', ') };
  if (r.vistoBueno) cambios.vistoBuenoDirector = 'Sí';
  var aprobada = actualizar('Solicitudes', 'id', id, cambios);
  var docs = [];
  try {
    docs = documentosAlAprobar(aprobada, v, c);
    actualizar('Solicitudes', 'id', id, { documentos: docs.map(function (d) { return d.id; }).join(', ') });
  } catch (e) {
    registrar('Error al generar documentos', id + ' · ' + e.message);
  }
  registrar('Solicitud aprobada', id + ' · ' + r.patente + ' · ' + r.conductor + ' · reglas ' + check.reglas.join(', '));
  var detalle = esc(fechaLarga(fechaDe(s.fecha))) + ', ' + esc(horaTexto(s.salida)) + ' a ' + esc(horaTexto(s.regreso)) + ', destino ' + esc(s.destino);
  avisar(s.correoSolicitante, 'Solicitud ' + id + ' aprobada',
    '<p>Su solicitud <b>' + id + '</b> fue aprobada.</p><p>' + detalle + '<br>Vehículo ' + esc(v.tipo) + ' ' + esc(r.patente) + ', conductor ' + esc(r.conductor) + '.</p>');
  avisar(c.correo, 'Nueva salida asignada · ' + id,
    '<p>Tiene una salida asignada: ' + detalle + '.</p><p>Unidad ' + esc(s.unidad) + ', motivo: ' + esc(s.motivo) + '. Pasajeros: ' + esc(s.pasajeros) + '.<br>Vehículo ' + esc(r.patente) + '.</p>' +
    '<p><a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.destino + ', Rengo, Chile') + '">Ver destino en el mapa</a></p>');
  return paraCliente({ solicitud: buscar('Solicitudes', 'id', id), documentos: docs });
}

function api_vistoBueno(id) {
  exigir(LECTURA);
  actualizar('Solicitudes', 'id', id, { vistoBuenoDirector: 'Sí' });
  registrar('Visto bueno del Director', id);
  return true;
}

// ---------- Calendario ----------

function api_calendario(lunesIso) {
  exigir(LECTURA);
  var lunes = fechaDe(lunesIso) || _hoy();
  lunes = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() - ((lunes.getDay() + 6) % 7));
  var nombres = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  var sols = leer('Solicitudes'), u = umbrales(), fer = feriados();
  var dias = [];
  for (var i = 0; i < 7; i++) {
    var f = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
    var iso = isoFecha(f);
    var feriado = (leer('Feriados').filter(function (x) { return isoFecha(fechaDe(x.fecha)) === iso; })[0] || {}).nombre || '';
    dias.push({
      fecha: iso, nombre: nombres[i], feriado: feriado,
      bloques: _bloquesDia(f, u, fer).map(function (b) { return { bloque: b.bloque, unidad: b.unidad, conductor: b.conductor, titular: b.titular, patente: b.patente, problema: b.problema ? b.problema.texto : '' }; }),
      salidas: sols.filter(function (s) { return (s.estado === 'Aprobada' || s.estado === 'Realizada' || s.estado === 'Pendiente') && isoFecha(fechaDe(s.fecha)) === iso; })
        .map(function (s) { return { id: s.id, estado: s.estado, salida: horaTexto(s.salida), regreso: horaTexto(s.regreso), unidad: s.unidad, destino: s.destino, conductor: s.conductor, patente: s.patente, reglas: String(s.reglas || '') }; })
    });
  }
  return paraCliente({ lunes: isoFecha(lunes), dias: dias, conductores: leer('Conductores').filter(function (c) { return c.activo !== 'No'; }).map(function (c) { return c.nombre; }) });
}

function api_guardarBloque(b) {
  exigir(COORD);
  var lista = leer('Calendarizacion');
  var existente = null;
  lista.forEach(function (c) { if (c.dia === b.dia && c.bloque === b.bloque && c.unidad === b.unidadAnterior) existente = c; });
  conBloqueo(function () {
    var h = hoja('Calendarizacion');
    if (existente && b.eliminar) { h.deleteRow(existente._fila); }
    else if (existente) { h.getRange(existente._fila, 1, 1, 4).setValues([[b.dia, b.bloque, b.unidad, b.conductor]]); }
    else { h.appendRow([b.dia, b.bloque, b.unidad, b.conductor]); }
    delete _cache.Calendarizacion;
  });
  registrar('Calendarización', JSON.stringify(b));
  return true;
}

// ---------- Flota y conductores ----------

function api_flota() {
  exigir(LECTURA);
  var u = umbrales();
  var lunes = _hoy(); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
  var fotos = leer('Fotos'), ots = leer('Ordenes_trabajo'), viajes = leer('Viajes');
  return paraCliente(leer('Flota').map(function (v) {
    var o = {};
    for (var k in v) o[k] = v[k];
    o.vencimientos = _vencimientosVehiculo(v, u);
    o.mantencion = _mantencionVehiculo(v, u);
    o.fotosSemana = fotos.filter(function (f) { return f.patente === v.patente && fechaDe(f.fecha) >= lunes; }).length;
    o.ultimasFotos = fotos.filter(function (f) { return f.patente === v.patente; }).slice(-4).map(function (f) { return { angulo: f.angulo, url: f.url, fecha: f.fecha }; });
    o.otAbiertas = ots.filter(function (x) { return x.patente === v.patente && x.estado !== 'Cerrada'; }).length;
    o.viajesMes = viajes.filter(function (x) { return x.patente === v.patente && _enMes(x.fecha, _mesDe()); }).length;
    return o;
  }));
}

var CAMPOS_VEHICULO = ['tipo', 'marcaModelo', 'estado', 'ubicacion', 'tag', 'capacidad', 'licenciaRequerida', 'kmActual',
  'kmUltimaMantencion', 'fechaUltimaMantencion', 'revisionVence', 'soapVence', 'permisoVence', 'ultimoFolio', 'notas'];

function api_guardarVehiculo(patente, cambios) {
  exigir(COORD);
  var limpio = _limpiar(cambios, CAMPOS_VEHICULO);
  if ('licenciaRequerida' in limpio) {
    limpio.licenciaRequerida = limpiarClases(String(limpio.licenciaRequerida || '').replace('Por registrar', ''));
    if (limpio.licenciaRequerida === null) throw new Error('Marque las licencias que sirven para este vehículo.');
  }
  if (!buscar('Flota', 'patente', patente)) {
    if (!/^[A-Z]{2,4}-?\d{2,4}$/.test(String(patente).toUpperCase())) throw new Error('Patente no válida.');
    limpio.patente = String(patente).toUpperCase();
    agregar('Flota', limpio);
  } else {
    actualizar('Flota', 'patente', patente, limpio);
  }
  registrar('Vehículo actualizado', patente + ' · ' + JSON.stringify(cambios));
  return true;
}

function _limpiar(cambios, permitidos) {
  var r = {};
  permitidos.forEach(function (k) {
    if (!(k in cambios)) return;
    var v = cambios[k];
    r[k] = (COLUMNAS_FECHA.indexOf(k) >= 0) ? (v ? fechaDe(v) : '') : v;
  });
  return r;
}

function api_conductores() {
  exigir(LECTURA);
  var u = umbrales(), fer = feriados(), mes = _mesDe();
  var mats = leer('Materiales');
  return paraCliente(leer('Conductores').map(function (c) {
    var o = {};
    for (var k in c) o[k] = c[k];
    o.horas = _horasConductor(c.nombre, mes, u, fer);
    o.materiales = mats.filter(function (m) { return m.conductor === c.nombre; });
    o.ausencias = _ausencias().filter(function (x) { return x.conductor === c.nombre && x.hasta >= _hoy(); });
    return o;
  }));
}

var CAMPOS_CONDUCTOR = ['correo', 'calidadJuridica', 'patenteHabitual', 'claseLicencia', 'licenciaVence', 'topeDiurnas', 'topeNocturnas', 'activo'];

function api_guardarConductor(nombre, cambios) {
  exigir(COORD);
  var limpio = _limpiar(cambios, CAMPOS_CONDUCTOR);
  if (limpio.correo && !new RegExp('@' + DOMINIO.replace('.', '\\.') + '$', 'i').test(limpio.correo)) throw new Error('El correo debe ser @' + DOMINIO + '.');
  if (!buscar('Conductores', 'nombre', nombre)) { limpio.nombre = String(nombre).trim(); if (!limpio.activo) limpio.activo = 'Sí'; agregar('Conductores', limpio); }
  else actualizar('Conductores', 'nombre', nombre, limpio);
  registrar('Conductor actualizado', nombre + ' · ' + JSON.stringify(cambios));
  return true;
}

function api_registrarMaterial(m) {
  exigir(COORD);
  if (!m.conductor || !m.implemento) throw new Error('Indique conductor e implemento.');
  var n = agregar('Materiales', { fecha: _hoy(), conductor: m.conductor, implemento: m.implemento, cantidad: +m.cantidad || 1, estado: m.estado || 'Entregado', observacion: m.observacion || '' });
  registrar('Material entregado', n.id + ' · ' + m.conductor + ' · ' + m.implemento);
  return paraCliente(n);
}

// ---------- Viajes y jornadas ----------

function api_viajes(mesIso) {
  exigir(LECTURA);
  var mes = _mesDe(mesIso);
  return paraCliente({
    viajes: leer('Viajes').filter(function (v) { return _enMes(v.fecha, mes); }).reverse(),
    jornadas: leer('Jornadas').filter(function (j) { return _enMes(j.fecha, mes); }).reverse()
  });
}

function api_corregirViaje(id, cambios) {
  exigir(COORD);
  var v = buscar('Viajes', 'id', id);
  if (!v) throw new Error('No existe el viaje ' + id + '.');
  var c = _limpiar(cambios, ['horaSalida', 'kmSalida', 'horaLlegada', 'kmLlegada', 'destino', 'motivo', 'novedad']);
  var ks = 'kmSalida' in c ? c.kmSalida : v.kmSalida, kl = 'kmLlegada' in c ? c.kmLlegada : v.kmLlegada;
  if (kl !== '' && kl !== null) {
    var err = validarCierreViaje(ks, kl);
    if (err) throw new Error(err);
    c.km = +kl - +ks;
  }
  actualizar('Viajes', 'id', id, c);
  registrar('Viaje corregido por coordinación', id + ' · ' + JSON.stringify(cambios));
  return true;
}

function api_corregirJornada(id, cambios) {
  exigir(COORD);
  var j = buscar('Jornadas', 'id', id);
  if (!j) throw new Error('No existe la jornada ' + id + '.');
  var c = _limpiar(cambios, ['entrada', 'inicioColacion', 'finColacion', 'salida', 'observacion']);
  var n = {}; for (var k in j) n[k] = j[k]; for (k in c) n[k] = c[k];
  _calcularJornada(n);
  actualizar('Jornadas', 'id', id, n);
  registrar('Jornada corregida por coordinación', id + ' · ' + JSON.stringify(cambios));
  return true;
}

function _calcularJornada(j) {
  var col = 0;
  var ic = aMinutos(horaTexto(j.inicioColacion)), fc = aMinutos(horaTexto(j.finColacion));
  if (!isNaN(ic) && !isNaN(fc) && fc > ic) col = fc - ic;
  j.colacionMin = col;
  if (j.salida) {
    var h = horasExtras({ fecha: fechaDe(j.fecha), entrada: horaTexto(j.entrada), salida: horaTexto(j.salida), colacionMin: col }, umbrales(), feriados());
    j.diurnasMin = h.diurnasMin; j.nocturnasMin = h.nocturnasMin;
  }
  return j;
}

// ---------- Mantención ----------

function api_mantencion() {
  exigir(LECTURA);
  var u = umbrales();
  return paraCliente({
    plan: leer('Flota').filter(function (v) { return v.estado !== 'De baja'; }).map(function (v) {
      return { patente: v.patente, tipo: v.tipo, kmActual: v.kmActual, kmUltimaMantencion: v.kmUltimaMantencion, fechaUltimaMantencion: v.fechaUltimaMantencion, mantencion: _mantencionVehiculo(v, u) };
    }),
    ordenes: leer('Ordenes_trabajo').slice().reverse(),
    historial: leer('Mantenciones').slice().reverse(),
    estados: ESTADOS_OT
  });
}

function api_guardarOT(ot) {
  exigir(COORD);
  var campos = ['patente', 'origen', 'descripcion', 'estado', 'proveedor', 'ordenCompra', 'costo'];
  var c = _limpiar(ot, campos);
  if (ot.id) {
    var actual = buscar('Ordenes_trabajo', 'id', ot.id);
    if (c.estado === 'Cerrada' && actual.estado !== 'Cerrada') c.cierre = _hoy();
    actualizar('Ordenes_trabajo', 'id', ot.id, c);
    registrar('Orden de trabajo actualizada', ot.id + ' · ' + JSON.stringify(c));
    return true;
  }
  if (!c.patente || !c.descripcion) throw new Error('Indique vehículo y descripción.');
  c.estado = c.estado || 'Por cotizar'; c.origen = c.origen || 'Coordinación'; c.apertura = _hoy();
  var n = agregar('Ordenes_trabajo', c);
  registrar('Orden de trabajo abierta', n.id + ' · ' + c.patente);
  return paraCliente(n);
}

function api_registrarMantencion(m) {
  exigir(COORD);
  if (!m.patente || !m.km || !m.fecha) throw new Error('Indique vehículo, fecha y kilometraje.');
  var v = buscar('Flota', 'patente', m.patente);
  if (!v) throw new Error('No existe el vehículo.');
  var n = agregar('Mantenciones', { patente: m.patente, fecha: fechaDe(m.fecha), km: +m.km, tipo: m.tipo || 'Preventiva', descripcion: m.descripcion || '', idOT: m.idOT || '' });
  var cambios = { kmUltimaMantencion: +m.km, fechaUltimaMantencion: fechaDe(m.fecha) };
  if (!v.kmActual || +m.km > +v.kmActual) cambios.kmActual = +m.km;
  actualizar('Flota', 'patente', m.patente, cambios);
  if (m.idOT) actualizar('Ordenes_trabajo', 'id', m.idOT, { estado: 'Cerrada', cierre: _hoy() });
  registrar('Mantención registrada', n.id + ' · ' + m.patente + ' · ' + m.km + ' km');
  return true;
}

// ---------- Horas extras ----------

function api_horas(mesIso) {
  exigir(LECTURA);
  var mes = _mesDe(mesIso), u = umbrales(), fer = feriados();
  return paraCliente({
    mes: mes.y + '-' + (mes.m < 9 ? '0' : '') + (mes.m + 1),
    umbral: u.topeAlerta,
    conductores: leer('Conductores').filter(function (c) { return c.activo !== 'No'; }).map(function (c) {
      var h = _horasConductor(c.nombre, mes, u, fer);
      h.nombre = c.nombre;
      return h;
    })
  });
}

// ---------- Documentos ----------

function api_documentos() {
  exigir(LECTURA);
  return paraCliente(leer('Documentos').slice().reverse());
}

function api_marcarDocumento(id, estado) {
  var u = exigir(COORD);
  if (ESTADOS_DOC.indexOf(estado) < 0) throw new Error('Estado no válido.');
  actualizar('Documentos', 'id', id, { estado: estado, revisadoPor: u.correo });
  registrar('Documento ' + estado.toLowerCase(), id);
  return true;
}

function api_cierreMes(mesIso) {
  exigir(COORD);
  var mes = _mesDe(mesIso);
  return paraCliente(mensual(new Date(mes.y, mes.m, 1)));
}

// ---------- Configuración ----------

function api_config() {
  exigir(LECTURA);
  return paraCliente({ umbrales: leer('Umbrales'), feriados: leer('Feriados'), usuarios: leer('Usuarios'), perfiles: [PERFILES.COORDINACION, PERFILES.DIRECCION, PERFILES.CONDUCTOR, 'Inactivo'], registro: leer('Registro').slice(-60).reverse() });
}

function api_guardarUmbral(clave, valor) {
  exigir(COORD);
  if (typeof UMBRALES_POR_DEFECTO[clave] === 'number' && isNaN(+String(valor).replace(',', '.'))) throw new Error('Ingrese un número.');
  if (/^(jornada|nocturna|permiso|viernes|bloque)/.test(clave) && isNaN(aMinutos(valor))) throw new Error('Ingrese una hora HH:MM.');
  var v = typeof UMBRALES_POR_DEFECTO[clave] === 'number' ? String(valor).replace(',', '.') : String(valor);
  if (buscar('Umbrales', 'clave', clave)) actualizar('Umbrales', 'clave', clave, { valor: v });
  else agregar('Umbrales', { clave: clave, valor: v, descripcion: DESCRIPCION_UMBRALES[clave] || '' });
  registrar('Umbral modificado', clave + ' = ' + v);
  return true;
}

function api_guardarUsuario(us) {
  exigir(COORD);
  var correo = String(us.correo || '').toLowerCase().trim();
  if (!new RegExp('@' + DOMINIO.replace('.', '\\.') + '$').test(correo)) throw new Error('El correo debe ser @' + DOMINIO + '.');
  var datos = { correo: correo, nombre: us.nombre || '', perfil: us.perfil, unidad: us.unidad || '' };
  if (buscar('Usuarios', 'correo', correo)) actualizar('Usuarios', 'correo', correo, datos); else agregar('Usuarios', datos);
  registrar('Usuario', correo + ' · ' + us.perfil);
  return true;
}

function api_agregarFeriado(f) {
  exigir(COORD);
  if (!fechaDe(f.fecha)) throw new Error('Fecha no válida.');
  agregar('Feriados', { fecha: fechaDe(f.fecha), nombre: f.nombre || 'Feriado' });
  registrar('Feriado agregado', f.fecha);
  return true;
}

// ---------- App del conductor ----------

function _conductorActual() {
  var u = exigir(CONDUCTOR);
  var c = null;
  leer('Conductores').forEach(function (x) { if (String(x.correo).toLowerCase() === u.correo) c = x; });
  if (!c) throw new Error('Su correo no está asociado a un conductor. Pida a coordinación que lo registre en la pestaña Conductores.');
  return c;
}

/** Qué recordarle sobre sus datos en la pantalla Hoy: 'devuelta', 'falta' o nada. */
function _avisoFicha(c) {
  var e = buscar('Envios_ficha', 'conductor', c.nombre);
  if (e) return e.estado === 'Devuelto' ? 'devuelta' : e.estado === 'Por revisar' ? '' : 'falta';
  var f = buscar('Fichas', 'conductor', c.nombre);
  return f && f.rut && f.telefono && f.emergenciaTelefono ? '' : 'falta';
}

function api_hoy() {
  var c = _conductorActual();
  var hoy = _hoy(), iso = isoFecha(hoy);
  var viajes = leer('Viajes').filter(function (v) { return v.conductor === c.nombre; });
  var enCurso = viajes.filter(function (v) { return v.estado === 'En curso'; })[0] || null;
  var hechosHoy = viajes.filter(function (v) { return isoFecha(fechaDe(v.fecha)) === iso; });
  var salidas = leer('Solicitudes').filter(function (s) { return s.conductor === c.nombre && s.estado === 'Aprobada' && isoFecha(fechaDe(s.fecha)) === iso; });
  var proximas = leer('Solicitudes').filter(function (s) { return s.conductor === c.nombre && s.estado === 'Aprobada' && fechaDe(s.fecha) > hoy; })
    .sort(function (a, b) { return fechaDe(a.fecha) - fechaDe(b.fecha); }).slice(0, 5);
  var jornada = leer('Jornadas').filter(function (j) { return j.conductor === c.nombre && isoFecha(fechaDe(j.fecha)) === iso; })[0] || null;
  var v = buscar('Flota', 'patente', c.patenteHabitual);
  var lunes = new Date(hoy); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
  var fotos = leer('Fotos').filter(function (f) { return f.patente === c.patenteHabitual && fechaDe(f.fecha) >= lunes; }).map(function (f) { return f.angulo; });
  var u = umbrales();
  var bloques = _bloquesDia(hoy, u, feriados()).filter(function (b) { return b.conductor === c.nombre && !(b.problema && b.problema.tipo === 'conductor'); });
  salidas.forEach(function (s) { s.hecha = hechosHoy.some(function (h) { return h.idSolicitud === s.id; }); });
  var km = {};
  leer('Flota').forEach(function (x) { km[x.patente] = x.kmActual; });
  var paso = siguientePaso({
    ahora: aMinutos(Utilities.formatDate(new Date(), ZONA, 'HH:mm')), jornada: jornada, enCurso: enCurso,
    finJornada: aMinutos(hoy.getDay() === 5 ? u.jornadaFinVie : u.jornadaFinLunJue),
    salidas: salidas.filter(function (s) { return !s.hecha; }).map(function (s) { return { id: s.id, ini: aMinutos(horaTexto(s.salida)) }; }),
    // Un bloque cuenta como atendido cuando ya hubo un viaje de esa unidad en su horario
    bloques: bloques.map(function (b, i) { return { i: i, ini: b.ini, fin: b.fin, unidad: b.unidad }; })
      .filter(function (b) { return !hechosHoy.some(function (v) { var m = aMinutos(horaTexto(v.horaSalida)); return v.unidad === b.unidad && m >= b.ini - 60 && m < b.fin; }); })
  });
  return paraCliente({
    paso: paso, km: km,
    conductor: { nombre: c.nombre, patenteHabitual: c.patenteHabitual }, ficha: _avisoFicha(c),
    fecha: fechaLarga(hoy),
    bloques: bloques, salidas: salidas,
    proximas: proximas,
    enCurso: enCurso, hechosHoy: hechosHoy, jornada: jornada,
    vehiculo: v ? { patente: v.patente, tipo: v.tipo, kmActual: v.kmActual, fotosSemana: fotos } : null,
    flota: leer('Flota').filter(function (x) { return x.estado === 'Operativa'; }).map(function (x) { return x.patente; })
  });
}

function api_marcarJornada(tipo) {
  var c = _conductorActual();
  var campos = ['entrada', 'inicioColacion', 'finColacion', 'salida'];
  if (campos.indexOf(tipo) < 0) throw new Error('Marca no válida.');
  var ahora = Utilities.formatDate(new Date(), ZONA, 'HH:mm');
  var iso = isoFecha(_hoy());
  var j = leer('Jornadas').filter(function (x) { return x.conductor === c.nombre && isoFecha(fechaDe(x.fecha)) === iso; })[0];
  if (!j) {
    if (tipo !== 'entrada') throw new Error('Marque primero la entrada.');
    j = agregar('Jornadas', { fecha: _hoy(), conductor: c.nombre, entrada: ahora });
  } else {
    if (j[tipo]) throw new Error('Ya marcó ' + { entrada: 'la entrada', inicioColacion: 'el inicio de colación', finColacion: 'el fin de colación', salida: 'la salida' }[tipo] + ' a las ' + horaTexto(j[tipo]) + '.');
    if (tipo === 'salida' && leer('Viajes').some(function (v) { return v.conductor === c.nombre && v.estado === 'En curso'; })) throw new Error('Cierre el viaje en curso antes de marcar la salida.');
    var n = {}; for (var k in j) n[k] = j[k];
    n[tipo] = ahora;
    _calcularJornada(n);
    actualizar('Jornadas', 'id', j.id, n);
  }
  registrar('Jornada: ' + tipo, c.nombre + ' ' + ahora);
  return api_hoy();
}

function api_iniciarViaje(d) {
  var c = _conductorActual();
  if (leer('Viajes').some(function (v) { return v.conductor === c.nombre && v.estado === 'En curso'; })) throw new Error('Ya tiene un viaje en curso.');
  var km = +d.km;
  if (!d.km || isNaN(km) || km <= 0) throw new Error('Indique el kilometraje de salida.');
  var sol = d.idSolicitud ? buscar('Solicitudes', 'id', d.idSolicitud) : null;
  if (d.idSolicitud && (!sol || sol.conductor !== c.nombre)) throw new Error('La salida no está asignada a usted.');
  var patente = sol ? sol.patente : (d.patente || c.patenteHabitual);
  var v = buscar('Flota', 'patente', patente);
  if (!v) throw new Error('Indique el vehículo.');
  var lic = _licencia(c, v, _hoy());
  if (lic && lic.bloquea) throw new Error(lic.texto + '. No inicie el viaje y avise a Coordinación.');
  if (v.kmActual && km < +v.kmActual - 5) throw new Error('El kilometraje (' + km + ') es menor que el último registrado para ' + patente + ' (' + v.kmActual + '). Revise el odómetro.');
  if (!sol && !String(d.destino || '').trim()) throw new Error('Indique el destino.');
  var n = agregar('Viajes', {
    idSolicitud: sol ? sol.id : '', fecha: _hoy(), conductor: c.nombre, patente: patente,
    unidad: sol ? sol.unidad : (d.unidad || ''), destino: sol ? sol.destino : d.destino, motivo: sol ? sol.motivo : (d.motivo || d.unidad || ''),
    horaSalida: Utilities.formatDate(new Date(), ZONA, 'HH:mm'), kmSalida: km, estado: 'En curso'
  });
  actualizar('Flota', 'patente', patente, { kmActual: Math.max(km, +v.kmActual || 0) });
  registrar('Viaje iniciado', n.id + ' · ' + patente + ' · ' + km + ' km');
  return api_hoy();
}

function api_cerrarViaje(id, d) {
  var c = _conductorActual();
  var v = buscar('Viajes', 'id', id);
  if (!v || v.conductor !== c.nombre) throw new Error('El viaje no es suyo.');
  if (v.estado !== 'En curso') throw new Error('El viaje ya está cerrado.');
  var err = validarCierreViaje(v.kmSalida, d.km);
  if (err) throw new Error(err);
  var km = +d.km;
  var cambios = { horaLlegada: Utilities.formatDate(new Date(), ZONA, 'HH:mm'), kmLlegada: km, km: km - +v.kmSalida,
    novedad: d.novedad || '', novedadMecanica: d.mecanica ? 'Sí' : 'No', estado: 'Cerrado' };
  var mensajes = [];
  // Regla 12: novedad mecánica abre una orden de trabajo
  if (d.mecanica && String(d.novedad || '').trim()) {
    var ot = agregar('Ordenes_trabajo', { patente: v.patente, origen: 'Informe diario del ' + Utilities.formatDate(new Date(), ZONA, 'dd-MM'), descripcion: d.novedad + ', reportado por ' + c.nombre, estado: 'Por cotizar', apertura: _hoy() });
    cambios.idOT = ot.id;
    mensajes.push('Se abrió la orden de trabajo ' + ot.id + '.');
    avisar(correosCoordinacion(), 'Novedad mecánica ' + v.patente + ' · ' + ot.id, '<p>' + esc(c.nombre) + ' reportó en ' + esc(v.patente) + ': ' + esc(d.novedad) + '</p><p>Se abrió la orden de trabajo ' + ot.id + ' (regla 12).</p>');
  }
  actualizar('Viajes', 'id', id, cambios);
  var veh = buscar('Flota', 'patente', v.patente);
  actualizar('Flota', 'patente', v.patente, { kmActual: Math.max(km, +veh.kmActual || 0) });
  if (v.idSolicitud) actualizar('Solicitudes', 'id', v.idSolicitud, { estado: 'Realizada' });
  // Regla 13: mantención al 90 % del intervalo
  var m = _mantencionVehiculo(buscar('Flota', 'patente', v.patente), umbrales());
  if (m.estado === 'Programar esta semana' || m.estado === 'Vencida por kilometraje') {
    var abierta = leer('Ordenes_trabajo').some(function (o) { return o.patente === v.patente && o.origen === 'Plan de mantención' && o.estado !== 'Cerrada'; });
    if (!abierta && m.avance !== null && m.avance >= umbrales().mantAviso) {
      var otp = agregar('Ordenes_trabajo', { patente: v.patente, origen: 'Plan de mantención', descripcion: 'Mantención de ' + m.proximaKm + ' km', estado: 'Por cotizar', apertura: _hoy() });
      mensajes.push(v.patente + ' llegó al ' + Math.round(m.avance * 100) + ' % del intervalo de mantención. Se abrió ' + otp.id + '.');
      avisar(correosCoordinacion(), 'Mantención ' + v.patente + ' · ' + otp.id, '<p>' + esc(v.patente) + ' está al ' + Math.round(m.avance * 100) + ' % del intervalo (regla 13). Programe la mantención de ' + m.proximaKm + ' km.</p>');
    }
  }
  registrar('Viaje cerrado', id + ' · ' + (km - +v.kmSalida) + ' km');
  var r = api_hoy();
  r.mensajes = mensajes;
  return r;
}

function api_subirFoto(patente, angulo, dataUrl, km) {
  var c = _conductorActual();
  var m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(dataUrl || '');
  if (!m) throw new Error('Imagen no válida.');
  var carpeta = _subcarpeta(DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('CARPETA_FOTOS')), patente);
  var nombre = patente + ' ' + Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HHmm') + ' ' + angulo + '.jpg';
  var archivo = carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], nombre));
  agregar('Fotos', { fecha: _hoy(), patente: patente, conductor: c.nombre, angulo: angulo, km: km || '', url: archivo.getUrl() });
  if (angulo === 'Odómetro' && +km > 0) {
    var v = buscar('Flota', 'patente', patente);
    if (v && +km > (+v.kmActual || 0)) actualizar('Flota', 'patente', patente, { kmActual: +km });
  }
  registrar('Foto semanal', patente + ' · ' + angulo);
  return api_hoy();
}

function api_miMes() {
  var c = _conductorActual();
  var mes = _mesDe(), u = umbrales(), fer = feriados();
  return paraCliente({
    viajes: leer('Viajes').filter(function (v) { return v.conductor === c.nombre && _enMes(v.fecha, mes); }).reverse(),
    jornadas: leer('Jornadas').filter(function (j) { return j.conductor === c.nombre && _enMes(j.fecha, mes); }).reverse(),
    horas: _horasConductor(c.nombre, mes, u, fer)
  });
}
