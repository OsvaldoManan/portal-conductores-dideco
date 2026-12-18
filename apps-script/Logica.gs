/**
 * Lógica pura del Portal DIDECO: reglas, avisos, horas extras, mantención y vencimientos.
 * No usa servicios de Google, para poder probarse fuera de Apps Script (tests/correr.sh).
 */

var UMBRALES_POR_DEFECTO = {
  topeAlerta: 0.8,            // Alerta al porcentaje del tope de horas extras
  descansoH: 10,              // Descanso mínimo entre jornadas (h), validar con RR.HH.
  salidaMaxH: 10,             // Duración máxima de una salida (h)
  mantKm: 10000,              // Intervalo de mantención (km)
  mantMeses: 6,               // Intervalo de mantención (meses)
  mantAviso: 0.9,             // Aviso de mantención (porcentaje del intervalo)
  anticipacionDias: 2,        // Anticipación mínima de solicitudes (días)
  vencimientoAvisoDias: 30,   // Aviso de revisión, SOAP y permiso
  jornadaInicio: '08:30',
  jornadaFinLunJue: '17:30',
  jornadaFinVie: '16:30',
  nocturnaDesde: '21:00',     // Validar con RR.HH.
  nocturnaHasta: '07:00',
  permisoDesde: '18:00',      // Regla 2: regreso después de esta hora
  viernesFindeDesde: '14:30'  // Regla 3: viernes desde 14:31
};

var DIA_MS = 24 * 60 * 60 * 1000;

function aMinutos(hhmm) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return NaN;
  var h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return NaN;
  return h * 60 + mi;
}

function aHora(min) {
  var h = Math.floor(min / 60), m = min % 60;
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

function isoFecha(f) {
  var m = f.getMonth() + 1, d = f.getDate();
  return f.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
}

function soloFecha(f) { return new Date(f.getFullYear(), f.getMonth(), f.getDate()); }

function diasEntre(desde, hasta) {
  return Math.round((soloFecha(hasta) - soloFecha(desde)) / DIA_MS);
}

function esFeriadoOFinde(fecha, feriados) {
  var dia = fecha.getDay();
  return dia === 0 || dia === 6 || (feriados || []).indexOf(isoFecha(fecha)) >= 0;
}

function conUmbrales(u) {
  var r = {}, k;
  for (k in UMBRALES_POR_DEFECTO) r[k] = UMBRALES_POR_DEFECTO[k];
  for (k in (u || {})) if (u[k] !== '' && u[k] !== null && u[k] !== undefined) r[k] = u[k];
  return r;
}

/** Devuelve un mensaje de error o null si la solicitud es válida. */
function validarSolicitud(sol) {
  if (!(sol.fecha instanceof Date) || isNaN(sol.fecha)) return 'Indique la fecha de salida.';
  var s = aMinutos(sol.salida), r = aMinutos(sol.regreso);
  if (isNaN(s) || isNaN(r)) return 'Indique horas válidas de salida y regreso (HH:MM).';
  if (r <= s) return 'La hora de regreso debe ser posterior a la de salida. Si la salida termina al día siguiente, registre dos solicitudes.';
  return null;
}

/** Reglas 1 a 4 que aplica una solicitud aprobada. */
function reglasAlAprobar(sol, feriados, umbrales) {
  var u = conUmbrales(umbrales);
  var s = aMinutos(sol.salida), r = aMinutos(sol.regreso);
  var reglas = [];
  if (esFeriadoOFinde(sol.fecha, feriados)) {
    reglas.push(3);
  } else if (sol.fecha.getDay() === 5) {
    var corte = aMinutos(u.viernesFindeDesde);
    if (s < corte) reglas.push(1);
    if (r > corte) reglas.push(3);
  } else {
    var permiso = aMinutos(u.permisoDesde);
    if (s < permiso) reglas.push(1);
    if (r > permiso) reglas.push(2);
  }
  if (sol.fueraComuna) reglas.push(4);
  return reglas;
}

/**
 * Avisos al recibir una solicitud (reglas 8, 9, 14 y 15).
 * ctx: {hoy, capacidad, umbrales, horasConductor?, ultimoTerminoConductor?, vehiculoBloqueado?}
 */
function avisosSolicitud(sol, ctx) {
  var u = conUmbrales(ctx.umbrales);
  var avisos = [];
  var dias = diasEntre(ctx.hoy, sol.fecha);
  if (dias < u.anticipacionDias) {
    avisos.push({ codigo: 'anticipacion', regla: 14, texto: 'Pedida con menos de ' + (u.anticipacionDias * 24) + ' horas de anticipación. Requiere visto bueno del Director.' });
  }
  if (ctx.capacidad !== null && ctx.capacidad !== undefined && ctx.capacidad !== '' && +sol.pasajeros > +ctx.capacidad) {
    avisos.push({ codigo: 'capacidad', regla: 14, texto: sol.pasajeros + ' pasajeros en un vehículo de ' + ctx.capacidad + ' plazas.' });
  }
  var duracionH = (aMinutos(sol.regreso) - aMinutos(sol.salida)) / 60;
  if (duracionH > u.salidaMaxH) {
    avisos.push({ codigo: 'duracion', regla: 15, texto: 'Salida de ' + duracionH + ' horas, sobre el máximo de ' + u.salidaMaxH + '. Considere relevo o segundo conductor.' });
  }
  if (ctx.ultimoTerminoConductor) {
    var inicio = new Date(sol.fecha.getFullYear(), sol.fecha.getMonth(), sol.fecha.getDate(), 0, aMinutos(sol.salida));
    var descanso = (inicio - ctx.ultimoTerminoConductor) / 3600000;
    if (descanso < u.descansoH) {
      avisos.push({ codigo: 'descanso', regla: 15, texto: 'El conductor tendría ' + Math.max(0, Math.round(descanso * 10) / 10) + ' horas de descanso, bajo el mínimo de ' + u.descansoH + '.' });
    }
  }
  if (ctx.horasConductor) {
    var eh = estadoHoras(ctx.horasConductor, u.topeAlerta);
    if (eh === 'Sobre el umbral' || eh === 'Supera el tope') {
      avisos.push({ codigo: 'horas', regla: 8, texto: 'Horas extras del conductor: ' + eh.toLowerCase() + '. Sugiera otro conductor o tiempo compensado.' });
    }
  }
  if (ctx.vehiculoBloqueado) {
    avisos.push({ codigo: 'vencimientos', regla: 9, texto: 'El vehículo tiene revisión técnica, SOAP o permiso vencido.' });
  }
  return avisos;
}

/** Minutos extra diurnos y nocturnos de una jornada. */
function horasExtras(jornada, umbrales, feriados) {
  var u = conUmbrales(umbrales);
  var e = aMinutos(jornada.entrada), s = aMinutos(jornada.salida);
  if (isNaN(e) || isNaN(s) || s <= e) return { diurnasMin: 0, nocturnasMin: 0 };
  if (esFeriadoOFinde(jornada.fecha, feriados)) {
    return { diurnasMin: 0, nocturnasMin: Math.max(0, s - e - (+jornada.colacionMin || 0)) };
  }
  var ini = aMinutos(u.jornadaInicio);
  var fin = aMinutos(jornada.fecha.getDay() === 5 ? u.jornadaFinVie : u.jornadaFinLunJue);
  var nocDesde = aMinutos(u.nocturnaDesde), nocHasta = aMinutos(u.nocturnaHasta);
  var diurnas = 0, nocturnas = 0;
  function sumar(a, b) {
    for (var m = a; m < b; m++) {
      if (m >= nocDesde || m < nocHasta) nocturnas++; else diurnas++;
    }
  }
  if (e < ini) sumar(e, Math.min(s, ini));
  if (s > fin) sumar(Math.max(e, fin), s);
  return { diurnasMin: diurnas, nocturnasMin: nocturnas };
}

function estadoMantencion(v, umbrales, hoy) {
  var u = conUmbrales(umbrales);
  if (v.kmActual === null || v.kmActual === '' || v.kmUltima === null || v.kmUltima === '' || !(v.fechaUltima instanceof Date)) {
    return { avance: null, proximaKm: null, meses: null, estado: 'Por registrar' };
  }
  var avance = Math.round(((v.kmActual - v.kmUltima) / u.mantKm) * 1000) / 1000;
  var meses = Math.round(((soloFecha(hoy) - soloFecha(v.fechaUltima)) / DIA_MS) / 30.4);
  var estado = 'Al día';
  if (avance >= 1) estado = 'Vencida por kilometraje';
  else if (meses >= u.mantMeses) estado = 'Vencida por tiempo';
  else if (avance >= u.mantAviso || meses >= u.mantMeses - 1) estado = 'Programar esta semana';
  return { avance: avance, proximaKm: +v.kmUltima + u.mantKm, meses: meses, estado: estado };
}

/** Revisión técnica, SOAP y permiso de circulación. Vencido bloquea la asignación (regla 9). */
function estadoVencimientos(v, hoy, avisoDias) {
  var dias = avisoDias || UMBRALES_POR_DEFECTO.vencimientoAvisoDias;
  var nombres = { revision: 'Revisión técnica', soap: 'SOAP', permiso: 'Permiso de circulación' };
  var peor = null, faltan = [], detalle = [];
  for (var k in nombres) {
    var f = v[k];
    if (!(f instanceof Date) || isNaN(f)) { faltan.push(nombres[k]); continue; }
    var restan = diasEntre(hoy, f);
    if (restan < 0) detalle.push(nombres[k] + (k === 'revision' ? ' vencida' : ' vencido'));
    else if (restan <= dias) detalle.push(nombres[k] + ' vence en ' + restan + ' días');
    if (peor === null || restan < peor) peor = restan;
  }
  if (peor !== null && peor < 0) return { estado: 'Vencido', bloquea: true, detalle: detalle.join(' · ') };
  if (peor !== null && peor <= dias) return { estado: 'Vence pronto', bloquea: false, detalle: detalle.join(' · ') };
  if (faltan.length) return { estado: 'Registrar vencimientos', bloquea: false, detalle: 'Falta: ' + faltan.join(', ') };
  return { estado: 'Al día', bloquea: false, detalle: '' };
}

function estadoHoras(c, umbral) {
  if (!c.tope || +c.tope <= 0) return 'Por registrar';
  var avance = ((+c.usadas || 0) + (+c.comprometidas || 0)) / +c.tope;
  if (avance > 1) return 'Supera el tope';
  if (avance >= (umbral || UMBRALES_POR_DEFECTO.topeAlerta)) return 'Sobre el umbral';
  return 'Dentro del tope';
}

function validarCierreViaje(kmSalida, kmLlegada) {
  if (kmLlegada === null || kmLlegada === undefined || kmLlegada === '' || isNaN(+kmLlegada)) return 'Indique el kilometraje de llegada.';
  if (+kmLlegada < +kmSalida) return 'El kilometraje de llegada (' + kmLlegada + ') no puede ser menor que el de salida (' + kmSalida + ').';
  if (+kmLlegada - +kmSalida > 1500) return 'El recorrido supera 1.500 km. Revise el kilometraje.';
  return null;
}
