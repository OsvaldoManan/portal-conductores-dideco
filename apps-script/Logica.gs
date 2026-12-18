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
  bloqueMananaHasta: '13:00', // Fin del bloque de la mañana en la calendarización
  bloqueTardeDesde: '14:00',  // Inicio del bloque de la tarde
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

/** Asientos que ocupa una salida: pasajeros más funcionarios acompañantes, sin contar al conductor. */
function asientos(sol) { return (+sol.pasajeros || 0) + (+sol.acompanantes || 0); }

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
  if (ctx.capacidad !== null && ctx.capacidad !== undefined && ctx.capacidad !== '' && asientos(sol) > +ctx.capacidad) {
    avisos.push({ codigo: 'capacidad', regla: 14, texto: asientos(sol) + ' personas (pasajeros y acompañantes) en un vehículo de ' + ctx.capacidad + ' plazas.' });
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

// ---------- Línea de tiempo, sugerencias y siguiente paso ----------

/** Horario en minutos de un bloque de la calendarización (Mañana o Tarde). */
function horarioBloque(bloque, fecha, umbrales) {
  var u = conUmbrales(umbrales);
  if (bloque === 'Mañana') return { ini: aMinutos(u.jornadaInicio), fin: aMinutos(u.bloqueMananaHasta) };
  return { ini: aMinutos(u.bloqueTardeDesde), fin: aMinutos(fecha.getDay() === 5 ? u.jornadaFinVie : u.jornadaFinLunJue) };
}

function seCruzan(a, b) { return a.ini < b.fin && b.ini < a.fin; }

/**
 * Choques entre lo programado en un día: mismo vehículo o mismo conductor a la misma hora.
 * items: [{clave, tipo: 'bloque'|'salida', patente, conductor, unidad, ini, fin, texto}]
 * Una salida de la misma unidad que atiende el bloque no es un choque.
 */
function choquesDelDia(items) {
  var r = [];
  for (var i = 0; i < items.length; i++) {
    for (var j = i + 1; j < items.length; j++) {
      var a = items[i], b = items[j];
      if (a.tipo === 'bloque' && b.tipo === 'bloque' || !seCruzan(a, b)) continue;
      if (a.tipo !== b.tipo && a.unidad === b.unidad) continue;
      var mismoC = a.conductor && a.conductor === b.conductor, mismoV = a.patente && a.patente === b.patente;
      if (!mismoC && !mismoV) continue;
      r.push({ claves: [a.clave, b.clave], texto: (mismoC ? a.conductor : a.patente) + ': ' + a.texto + ' coincide con ' + b.texto + ', de ' +
        aHora(Math.max(a.ini, b.ini)) + ' a ' + aHora(Math.min(a.fin, b.fin)) + '.' });
    }
  }
  return r;
}

/**
 * Ausencia de un conductor que se cruza con un tramo del día, o null.
 * ausencias: [{conductor, desde, hasta (Date), jornada: 'Todo el día'|'Mañana'|'Tarde', tipo}]; tramo: {ini, fin} en minutos
 */
function ausenciaEn(ausencias, conductor, fecha, tramo, umbrales) {
  var u = conUmbrales(umbrales), dia = isoFecha(fecha);
  return ausencias.filter(function (a) {
    if (a.conductor !== conductor || !a.desde || !a.hasta || dia < isoFecha(a.desde) || dia > isoFecha(a.hasta)) return false;
    var t = { ini: 0, fin: 1440 };
    if (a.jornada === 'Mañana') t.fin = aMinutos(u.bloqueTardeDesde);
    if (a.jornada === 'Tarde') t.ini = aMinutos(u.bloqueMananaHasta);
    return seCruzan(t, tramo);
  })[0] || null;
}

/** Devuelve un mensaje de error o null si la ausencia es válida. existentes: las ya registradas. */
function validarAusencia(a, existentes) {
  if (!a.conductor) return 'Elija el conductor.';
  if (!(a.desde instanceof Date) || !(a.hasta instanceof Date)) return 'Indique desde y hasta qué día.';
  if (a.hasta < a.desde) return 'La fecha de término no puede ser anterior a la de inicio.';
  if (diasEntre(a.desde, a.hasta) > 366) return 'La ausencia supera un año. Si dejó el cargo, marque al conductor como inactivo.';
  var choca = existentes.filter(function (e) {
    return e.conductor === a.conductor && e.desde && e.hasta && a.desde <= e.hasta && e.desde <= a.hasta &&
      (e.jornada === a.jornada || e.jornada === 'Todo el día' || a.jornada === 'Todo el día');
  })[0];
  return choca ? a.conductor + ' ya tiene una ausencia registrada en esas fechas (' + choca.id + ').' : null;
}

/**
 * Mejores combinaciones de vehículo y conductor para una solicitud.
 * vehiculos: [{patente, tipo, capacidad, operativo, bloqueado, mantencion, aceptadas}]
 * sol.conductorActual y sol.patenteActual (opcionales): asignación vigente, que se prefiere conservar al buscar un reemplazo
 * conductores: [{nombre, patenteHabitual, clases, vence, ausente, horas: {usadas, comprometidas, tope}, ultimoTermino}]
 * ocupacion: items del mismo día, como en choquesDelDia
 */
function sugerirAsignacion(sol, vehiculos, conductores, ocupacion, umbrales) {
  var u = conUmbrales(umbrales);
  var tramo = { ini: aMinutos(sol.salida), fin: aMinutos(sol.regreso) };
  var cruces = ocupacion.filter(function (o) { return seCruzan(o, tramo); });
  var inicio = new Date(sol.fecha.getFullYear(), sol.fecha.getMonth(), sol.fecha.getDate(), 0, tramo.ini);
  var descartes = [];
  function salidaDe(campo, valor) { return cruces.filter(function (o) { return o.tipo === 'salida' && o[campo] === valor; })[0]; }

  var vs = vehiculos.filter(function (v) {
    if (!v.operativo) return false;
    var s = salidaDe('patente', v.patente), motivo = '';
    if (v.bloqueado) motivo = 'documentos vencidos a la fecha de la salida';
    else if (v.capacidad !== null && asientos(sol) > v.capacidad) motivo = v.capacidad + ' plazas para ' + asientos(sol) + ' personas';
    else if (s) motivo = 'ocupado en ' + s.texto;
    if (motivo) descartes.push({ quien: v.patente, motivo: motivo });
    return !motivo;
  });
  var cs = conductores.filter(function (c) {
    var s = salidaDe('conductor', c.nombre), motivo = '';
    if (c.ausente) motivo = 'ausente en esa fecha';
    else if (revisarLicencia(c, null, sol.fecha)) motivo = 'licencia vencida a la fecha de la salida';
    else if (s) motivo = 'ocupado en ' + s.texto;
    if (motivo) descartes.push({ quien: c.nombre, motivo: motivo });
    return !motivo;
  });

  var pares = [];
  vs.forEach(function (v) {
    var sinLicencia = [];
    cs.forEach(function (c) {
      var p = 100, motivos = [], reparos = [];
      var objecion = false, lic = revisarLicencia(c, v, sol.fecha);
      if (lic && lic.bloquea) { sinLicencia.push(c.nombre); return; }
      if (lic) { p -= 10; reparos.push(lic.texto); }
      else motivos.push('Licencia adecuada y vigente');
      if (sol.conductorActual === c.nombre) { p += 40; motivos.push('Ya estaba a cargo'); }
      if (sol.patenteActual === v.patente) { p += 15; motivos.push('Mantiene el vehículo'); }
      if (c.patenteHabitual === v.patente) { p += 15; motivos.push('Es su vehículo habitual'); }
      if (v.capacidad === null) { p -= 10; reparos.push('Capacidad del vehículo sin registrar'); }
      else { p -= Math.min(20, v.capacidad - asientos(sol)); if (asientos(sol)) motivos.push(v.capacidad + ' plazas para ' + asientos(sol) + (asientos(sol) === 1 ? ' persona' : ' personas')); }
      if (String(v.mantencion || '').indexOf('Vencida') === 0) { p -= 25; reparos.push('Mantención ' + v.mantencion.toLowerCase()); }

      var ajenos = cruces.filter(function (o) { return o.tipo === 'bloque' && o.unidad !== sol.unidad && (o.conductor === c.nombre || o.patente === v.patente); });
      var propio = cruces.some(function (o) { return o.tipo === 'bloque' && o.unidad === sol.unidad && o.conductor === c.nombre; });
      ajenos.forEach(function (o) { p -= 30; objecion = true; reparos.push('Habría que mover ' + o.texto + (o.conductor === c.nombre ? '' : ', que usa este vehículo')); });
      if (propio) { p += 20; motivos.push('Ya atiende a ' + sol.unidad + ' en ese bloque'); }
      else if (!ajenos.length) motivos.push('Libre en ese horario');

      var eh = estadoHoras(c.horas, u.topeAlerta);
      if (eh === 'Por registrar') reparos.push('Tope de horas sin registrar');
      else {
        var av = ((+c.horas.usadas || 0) + (+c.horas.comprometidas || 0)) / +c.horas.tope;
        p -= Math.min(20, av * 20);
        if (eh === 'Supera el tope') { p -= 60; objecion = true; reparos.push('Supera su tope de horas extras'); }
        else if (eh === 'Sobre el umbral') { p -= 25; reparos.push('Horas extras al ' + Math.round(av * 100) + ' % del tope'); }
        else motivos.push('Horas extras al ' + Math.round(av * 100) + ' % del tope');
      }
      if (c.ultimoTermino) {
        var d = Math.max(0, Math.round((inicio - c.ultimoTermino) / 360000) / 10);
        // Un término el mismo día es parte de la misma jornada, no un descanso entre jornadas
        if (isoFecha(c.ultimoTermino) !== isoFecha(sol.fecha) && d < u.descansoH) { p -= 50; objecion = true; reparos.push('Solo ' + String(d).replace('.', ',') + ' h de descanso previo'); }
      }
      pares.push({ patente: v.patente, tipo: v.tipo, conductor: c.nombre, puntaje: Math.round(p), objecion: objecion, licenciaOk: !lic, motivos: motivos, reparos: reparos });
    });
    if (sinLicencia.length) descartes.push({ quien: v.patente + ' con ' + sinLicencia.join(', '), motivo: 'la licencia no sirve para este vehículo, que exige ' + limpiarClases(v.aceptadas).split(', ').join(' o ') });
  });
  pares.sort(function (a, b) {
    return b.puntaje - a.puntaje || (a.conductor < b.conductor ? -1 : a.conductor > b.conductor ? 1 : a.patente < b.patente ? -1 : 1);
  });
  // Hasta tres opciones, cada una con un conductor distinto
  var vistos = {}, opciones = pares.filter(function (x) { if (vistos[x.conductor]) return false; vistos[x.conductor] = true; return true; }).slice(0, 3);
  return { opciones: opciones, descartes: descartes };
}

/**
 * Siguiente paso del conductor: lo que muestra el botón principal de su app.
 * e: {ahora (minutos), jornada, enCurso, salidas (pendientes: {id, ini}), bloques (pendientes: {i, ini, fin}), finJornada}
 */
function siguientePaso(e) {
  var j = e.jornada || {};
  if (e.enCurso) return { accion: 'llegar' };
  if (j.salida) return { accion: 'fin' };
  if (!j.entrada) return { accion: 'entrada' };
  if (j.inicioColacion && !j.finColacion) return { accion: 'finColacion' };
  var salidas = (e.salidas || []).slice().sort(function (a, b) { return a.ini - b.ini; });
  var bloques = (e.bloques || []).filter(function (b) { return b.fin > e.ahora; }).sort(function (a, b) { return a.ini - b.ini; });
  var s = salidas[0], b = bloques[0];
  if (!j.inicioColacion && e.ahora >= 780 && e.ahora < 900 && !(s && s.ini <= e.ahora + 30)) return { accion: 'inicioColacion' };
  if (s && (!b || s.ini <= b.ini)) return { accion: 'salida', id: s.id };
  if (b) return { accion: 'bloque', i: b.i };
  if (e.ahora >= e.finJornada) return { accion: 'terminar' };
  return { accion: 'otro' };
}

// ---------- Ficha del conductor ----------

/** RUT como '12345678-5', o null si el dígito verificador no corresponde. Acepta puntos, espacios y k minúscula. */
function limpiarRut(v) {
  var t = String(v || '').toUpperCase().replace(/[^0-9K]/g, '');
  if (!/^\d{6,8}[0-9K]$/.test(t)) return null;
  var cuerpo = String(+t.slice(0, -1)), suma = 0, m = 2;
  for (var i = cuerpo.length - 1; i >= 0; i--) { suma += +cuerpo.charAt(i) * m; m = m === 7 ? 2 : m + 1; }
  var dv = 11 - suma % 11;
  dv = dv === 11 ? '0' : dv === 10 ? 'K' : String(dv);
  return dv === t.slice(-1) ? cuerpo + '-' + dv : null;
}

/** Teléfono chileno de 9 dígitos sin el 56, o null. */
function limpiarTelefono(v) {
  var t = String(v || '').replace(/\D/g, '');
  if (t.length === 11 && t.indexOf('56') === 0) t = t.slice(2);
  return /^[2-9]\d{8}$/.test(t) ? t : null;
}

/** Años cumplidos a la fecha indicada. */
function edadEn(nacimiento, hoy) {
  var e = hoy.getFullYear() - nacimiento.getFullYear();
  var falta = hoy.getMonth() < nacimiento.getMonth() || (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() < nacimiento.getDate());
  return falta ? e - 1 : e;
}

/** Nombre o parentesco escrito por una persona: letras, espacios y puntuación simple. Devuelve el texto limpio o null. */
function limpiarNombre(t) {
  t = String(t || '').trim().replace(/\s+/g, ' ');
  return t.length <= 60 && /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .,'()-]+$/.test(t) ? t : null;
}

/** Clases de licencia chilenas en el orden oficial, sin repetir. null si hay alguna que no existe. */
var CLASES_LICENCIA = ['A1', 'A2', 'A3', 'A4', 'A5', 'B', 'C', 'D', 'E', 'F'];
function limpiarClases(t) {
  var l = String(t || '').toUpperCase().split(/[,\s]+/).filter(Boolean);
  if (l.some(function (c) { return CLASES_LICENCIA.indexOf(c) < 0; })) return null;
  return CLASES_LICENCIA.filter(function (c) { return l.indexOf(c) >= 0; }).join(', ');
}

/** Qué otras clases habilitan para lo mismo que cada una (Ley 18.290, artículo 12). */
var TAMBIEN_SIRVEN = { A1: ['A2', 'A3'], A2: ['A3'], A4: ['A5'], B: ['A1', 'A2', 'A3', 'A4', 'A5'] };

/**
 * Si el conductor puede llevar el vehículo en esa fecha. Devuelve null, o {bloquea, texto}.
 * clases: las del conductor; aceptadas: las que sirven para el vehículo, basta una. Un dato sin registrar avisa, no impide.
 * Sin aceptadas ni patente revisa solo la vigencia.
 */
function revisarLicencia(conductor, vehiculo, fecha) {
  if (conductor.vence && conductor.vence < fecha) return { bloquea: true, texto: conductor.nombre + ' tiene la licencia vencida a esa fecha' };
  if (!vehiculo) return null;
  var tiene = limpiarClases(conductor.clases), sirven = limpiarClases(vehiculo.aceptadas);
  if (!sirven) return { bloquea: false, texto: 'Falta registrar qué licencia exige ' + vehiculo.patente };
  if (!tiene) return { bloquea: false, texto: 'Falta registrar la licencia de ' + conductor.nombre };
  sirven = sirven.split(', '); tiene = tiene.split(', ');
  var ok = tiene.some(function (c) { return sirven.some(function (s) { return s === c || (TAMBIEN_SIRVEN[s] || []).indexOf(c) >= 0; }); });
  if (!ok) return { bloquea: true, texto: 'La licencia ' + tiene.join(', ') + ' de ' + conductor.nombre + ' no sirve para ' + vehiculo.patente + ', que exige ' + sirven.join(' o ') };
  return conductor.vence ? null : { bloquea: false, texto: 'Falta registrar el vencimiento de la licencia de ' + conductor.nombre };
}

/** Días que faltan para el próximo cumpleaños (0 = hoy). El 29 de febrero se celebra el 1 de marzo en años no bisiestos. */
function diasParaCumple(nacimiento, hoy) {
  var c = new Date(hoy.getFullYear(), nacimiento.getMonth(), nacimiento.getDate());
  if (diasEntre(hoy, c) < 0) c = new Date(hoy.getFullYear() + 1, nacimiento.getMonth(), nacimiento.getDate());
  return diasEntre(hoy, c);
}
