// Pruebas de Logica.gs. Se ejecutan con tests/correr.sh (JavaScriptCore de macOS).
var fallas = 0, total = 0;
function igual(nombre, real, esperado) {
  total++;
  var a = JSON.stringify(real), b = JSON.stringify(esperado);
  if (a !== b) { fallas++; console.log('FALLA ' + nombre + '\n  real:     ' + a + '\n  esperado: ' + b); }
}
function d(y, m, dia) { return new Date(y, m - 1, dia); }

var U = UMBRALES_POR_DEFECTO;
var FER = ['2026-12-16'];
function sol(fecha, salida, regreso, fuera) { return { fecha: fecha, salida: salida, regreso: regreso, fueraComuna: !!fuera }; }

// Reglas al aprobar (martes 15 dic 2026, jueves 17, viernes 18, sábado 19, miércoles 16 feriado de prueba)
igual('regla 1 dentro de jornada', reglasAlAprobar(sol(d(2026,12,15), '10:00', '13:00'), FER), [1]);
igual('regla 2 regreso 19:00', reglasAlAprobar(sol(d(2026,12,17), '15:00', '19:00'), FER), [1, 2]);
igual('regla 3 viernes tarde', reglasAlAprobar(sol(d(2026,12,18), '15:00', '23:00'), FER), [3]);
igual('regla 3 sábado', reglasAlAprobar(sol(d(2026,12,19), '09:00', '13:00'), FER), [3]);
igual('regla 3 feriado', reglasAlAprobar(sol(d(2026,12,16), '09:00', '13:00'), FER), [3]);
igual('regla 1 y 4 fuera de comuna', reglasAlAprobar(sol(d(2026,12,18), '09:00', '13:00', true), FER), [1, 4]);
igual('regla 3 y 4', reglasAlAprobar(sol(d(2026,12,19), '07:00', '21:30', true), FER), [3, 4]);

// Validación de solicitud
igual('regreso anterior a salida', validarSolicitud(sol(d(2026,12,15), '13:00', '10:00')) !== null, true);
igual('regreso igual a salida', validarSolicitud(sol(d(2026,12,15), '13:00', '13:00')) !== null, true);
igual('solicitud válida', validarSolicitud(sol(d(2026,12,15), '10:00', '13:00')), null);
igual('hora inválida', validarSolicitud(sol(d(2026,12,15), '25:00', '26:00')) !== null, true);

// Avisos al recibir
function codigos(avisos) { return avisos.map(function (a) { return a.codigo; }); }
var s1 = sol(d(2026,12,16), '10:00', '12:00'); s1.pasajeros = 2; s1.acompanantes = 1;
igual('anticipación 1 día', codigos(avisosSolicitud(s1, { hoy: d(2026,12,15), capacidad: 4, umbrales: U })), ['anticipacion']);
var s2 = sol(d(2026,12,24), '07:00', '21:30'); s2.pasajeros = 17; s2.acompanantes = 2;
igual('capacidad y duración', codigos(avisosSolicitud(s2, { hoy: d(2026,12,10), capacidad: 4, umbrales: U })), ['capacidad', 'duracion']);
var s3 = sol(d(2026,12,24), '09:00', '12:00'); s3.pasajeros = 1; s3.acompanantes = 0;
igual('horas sobre umbral', codigos(avisosSolicitud(s3, { hoy: d(2026,12,10), capacidad: 4, umbrales: U, horasConductor: { usadas: 31, comprometidas: 2.5, tope: 40 } })), ['horas']);
igual('vehículo bloqueado', codigos(avisosSolicitud(s3, { hoy: d(2026,12,10), capacidad: 4, umbrales: U, vehiculoBloqueado: true })), ['vencimientos']);
igual('sin capacidad registrada no avisa', codigos(avisosSolicitud(s3, { hoy: d(2026,12,10), capacidad: null, umbrales: U })), []);
igual('descanso insuficiente', codigos(avisosSolicitud(sol(d(2026,12,24), '07:00', '10:00'), { hoy: d(2026,12,10), capacidad: 4, umbrales: U, ultimoTerminoConductor: new Date(2026, 11, 23, 23, 0) })), ['descanso']);

// Horas extras
function j(fecha, e, s, c) { return { fecha: fecha, entrada: e, salida: s, colacionMin: c }; }
igual('martes hasta 19:30', horasExtras(j(d(2026,12,15), '08:30', '19:30', 60), U, FER), { diurnasMin: 120, nocturnasMin: 0 });
igual('martes hasta 22:00', horasExtras(j(d(2026,12,15), '08:30', '22:00', 60), U, FER), { diurnasMin: 210, nocturnasMin: 60 });
igual('viernes hasta 18:00', horasExtras(j(d(2026,12,18), '08:30', '18:00', 60), U, FER), { diurnasMin: 90, nocturnasMin: 0 });
igual('sábado completo', horasExtras(j(d(2026,12,19), '09:00', '13:00', 0), U, FER), { diurnasMin: 0, nocturnasMin: 240 });
igual('feriado con colación', horasExtras(j(d(2026,12,16), '09:00', '14:00', 60), U, FER), { diurnasMin: 0, nocturnasMin: 240 });
igual('entrada temprana', horasExtras(j(d(2026,12,15), '07:30', '17:30', 60), U, FER), { diurnasMin: 60, nocturnasMin: 0 });
igual('jornada normal', horasExtras(j(d(2026,12,15), '08:30', '17:30', 60), U, FER), { diurnasMin: 0, nocturnasMin: 0 });

// Mantención (fecha de corte 15 dic 2026)
var hoy = d(2026,12,15);
var m1 = estadoMantencion({ kmActual: 96410, kmUltima: 90120, fechaUltima: d(2026,9,30) }, U, hoy);
igual('avance 0.629', [m1.avance, m1.proximaKm, m1.estado], [0.629, 100120, 'Al día']);
igual('vencida por tiempo', estadoMantencion({ kmActual: 112870, kmUltima: 103900, fechaUltima: d(2026,6,10) }, U, hoy).estado, 'Vencida por tiempo');
igual('programar 90%', estadoMantencion({ kmActual: 59100, kmUltima: 50000, fechaUltima: d(2026,11,1) }, U, hoy).estado, 'Programar esta semana');
igual('vencida por km', estadoMantencion({ kmActual: 60500, kmUltima: 50000, fechaUltima: d(2026,11,1) }, U, hoy).estado, 'Vencida por kilometraje');
igual('sin datos', estadoMantencion({ kmActual: null, kmUltima: null, fechaUltima: null }, U, hoy).estado, 'Por registrar');

// Vencimientos
var v0 = estadoVencimientos({ revision: null, soap: null, permiso: null }, hoy);
igual('sin vencimientos', [v0.estado, v0.bloquea], ['Registrar vencimientos', false]);
var v1 = estadoVencimientos({ revision: d(2026,12,1), soap: d(2027,3,31), permiso: d(2027,3,31) }, hoy);
igual('revisión vencida bloquea', [v1.estado, v1.bloquea], ['Vencido', true]);
var v2 = estadoVencimientos({ revision: d(2027,1,5), soap: d(2027,3,31), permiso: d(2027,3,31) }, hoy);
igual('a 21 días alerta', [v2.estado, v2.bloquea], ['Vence pronto', false]);
var v3 = estadoVencimientos({ revision: d(2027,6,5), soap: d(2027,3,31), permiso: d(2027,3,31) }, hoy);
igual('al día', [v3.estado, v3.bloquea], ['Al día', false]);

// Estado de horas
igual('dentro del tope', estadoHoras({ usadas: 18, comprometidas: 2, tope: 40 }, 0.8), 'Dentro del tope');
igual('sobre umbral', estadoHoras({ usadas: 31, comprometidas: 2.5, tope: 40 }, 0.8), 'Sobre el umbral');
igual('supera tope', estadoHoras({ usadas: 39, comprometidas: 2.5, tope: 40 }, 0.8), 'Supera el tope');
igual('sin tope', estadoHoras({ usadas: 10, comprometidas: 0, tope: null }, 0.8), 'Por registrar');

// Cierre de viaje
igual('km menor', validarCierreViaje(1000, 990) !== null, true);
igual('km vacío', validarCierreViaje(1000, null) !== null, true);
igual('km válido', validarCierreViaje(1000, 1017), null);

// Utilidades
igual('aMinutos', aMinutos('08:30'), 510);
igual('aHora', aHora(1261), '21:01');
igual('isoFecha', isoFecha(d(2027,1,4)), '2027-01-04');

console.log(total + ' pruebas, ' + fallas + ' fallas');
fallas === 0 ? 'OK' : 'FALLAS';
