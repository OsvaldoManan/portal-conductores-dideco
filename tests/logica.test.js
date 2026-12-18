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
var s4 = sol(d(2026,12,24), '09:00', '12:00'); s4.pasajeros = 3; s4.acompanantes = 2;
igual('los acompañantes ocupan asiento', codigos(avisosSolicitud(s4, { hoy: d(2026,12,10), capacidad: 4, umbrales: U })), ['capacidad']);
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

// Línea de tiempo y choques
igual('bloque mañana', horarioBloque('Mañana', d(2026,12,17)), { ini: 510, fin: 780 });
igual('bloque tarde viernes', horarioBloque('Tarde', d(2026,12,18)), { ini: 840, fin: 990 });
function it(clave, tipo, pat, con, uni, ini, fin) { return { clave: clave, tipo: tipo, patente: pat, conductor: con, unidad: uni, ini: aMinutos(ini), fin: aMinutos(fin), texto: clave }; }
var bA = it('bA', 'bloque', 'V1', 'Ana', 'Social', '08:30', '13:00');
igual('choque por conductor en otro vehículo', choquesDelDia([bA, it('s1', 'salida', 'V2', 'Ana', 'OLN', '12:00', '15:00')]).map(function (x) { return x.texto; }), ['Ana: bA coincide con s1, de 12:00 a 13:00.']);
igual('choque por vehículo', choquesDelDia([bA, it('s1', 'salida', 'V1', 'Luis', 'OLN', '12:00', '15:00')]).length, 1);
igual('misma unidad no choca', choquesDelDia([bA, it('s1', 'salida', 'V1', 'Ana', 'Social', '09:00', '11:00')]), []);
igual('horarios contiguos no chocan', choquesDelDia([bA, it('s1', 'salida', 'V1', 'Ana', 'OLN', '13:00', '15:00')]), []);

// Sugerencia de vehículo y conductor
function veh(p, cap, x) { var v = { patente: p, tipo: 'Camioneta', capacidad: cap, operativo: true, bloqueado: false, mantencion: 'Al día', aceptadas: 'B' }; for (var k in (x || {})) v[k] = x[k]; return v; }
function cond(n, hab, x) { var c = { nombre: n, patenteHabitual: hab, clases: 'B', vence: new Date(2030, 0, 1), horas: { usadas: 4, comprometidas: 0, tope: 40 }, ultimoTermino: null }; for (var k in (x || {})) c[k] = x[k]; return c; }
function pedido(s, r, pax, uni) { var x = sol(d(2026,12,17), s, r); x.pasajeros = pax; x.unidad = uni || 'OLN'; return x; }
function pares(r) { return r.opciones.map(function (o) { return o.conductor + '/' + o.patente; }); }
var V = [veh('V1', 4), veh('V2', 4)], C = [cond('Ana', 'V1'), cond('Luis', 'V2')];
igual('prefiere vehículo habitual', pares(sugerirAsignacion(pedido('15:00', '16:00', 2), V, C, [], U)), ['Ana/V1', 'Luis/V2']);
igual('evita el bloque ajeno', pares(sugerirAsignacion(pedido('09:00', '11:00', 2), V, C, [bA], U))[0], 'Luis/V2');
igual('prefiere a quien ya atiende la unidad', sugerirAsignacion(pedido('09:00', '11:00', 2, 'Social'), V, C.slice().reverse(), [bA], U).opciones[0].conductor, 'Ana');
var ocup = sugerirAsignacion(pedido('09:00', '11:00', 2), V, C, [it('s1', 'salida', 'V1', 'Ana', 'RSH', '10:00', '12:00')], U);
igual('descarta ocupados', pares(ocup), ['Luis/V2']);
igual('explica descartes', ocup.descartes.map(function (x) { return x.quien; }), ['V1', 'Ana']);
igual('sin vehículo con capacidad', sugerirAsignacion(pedido('09:00', '11:00', 17), V, C, [], U).opciones, []);
var conAc = pedido('09:00', '11:00', 3); conAc.acompanantes = 2;
igual('sugerencia cuenta acompañantes', pares(sugerirAsignacion(conAc, [veh('V1', 4), veh('V3', 9)], [C[0]], [], U)), ['Ana/V3']);
igual('descarta bloqueado y fuera de servicio', pares(sugerirAsignacion(pedido('09:00', '11:00', 2), [veh('V1', 4, { bloqueado: true }), veh('V2', 4, { operativo: false })], C, [], U)), []);
igual('licencia vencida', pares(sugerirAsignacion(pedido('09:00', '11:00', 2), V, [cond('Ana', 'V1', { vence: d(2026,12,16) }), C[1]], [], U)), ['Luis/V2']);
igual('relega a quien supera el tope', pares(sugerirAsignacion(pedido('09:00', '11:00', 2), V, [cond('Ana', 'V1', { horas: { usadas: 41, comprometidas: 0, tope: 40 } }), C[1]], [], U))[0], 'Luis/V2');
igual('relega descanso corto', sugerirAsignacion(pedido('07:00', '11:00', 2), V, [cond('Ana', 'V1', { ultimoTermino: new Date(2026, 11, 16, 23, 0) }), C[1]], [], U).opciones[1].reparos, ['Solo 8 h de descanso previo']);
igual('capacidad sin registrar es reparo', sugerirAsignacion(pedido('09:00', '11:00', 2), [veh('V1', null)], [C[0]], [], U).opciones[0].reparos, ['Capacidad del vehículo sin registrar']);

// Licencia según vehículo
function lic(clases, aceptadas, vence) { var x = revisarLicencia({ nombre: 'Ana', clases: clases, vence: vence === undefined ? d(2030,1,1) : vence }, { patente: 'V1', aceptadas: aceptadas }, d(2026,12,17)); return x ? (x.bloquea ? 'impide' : 'avisa') : null; }
igual('licencia B en vehículo B', lic('B', 'B'), null);
igual('profesional sirve para clase B', lic('A4', 'B'), null);
igual('B no sirve para A2', lic('B', 'A2'), 'impide');
igual('A3 cubre A2', lic('A3', 'A2'), null);
igual('A2 no cubre A3', lic('A2, B', 'A3'), 'impide');
igual('A5 cubre A4', lic('A5', 'A4'), null);
igual('A3 no sirve para carga', lic('A3', 'A4'), 'impide');
igual('D no sirve para B', lic('D', 'B'), 'impide');
igual('basta una de las aceptadas', lic('A2', 'A2, A3'), null);
igual('vehículo sin dato avisa', lic('B', 'Por registrar'), 'avisa');
igual('conductor sin dato avisa', lic('', 'B'), 'avisa');
igual('sin vencimiento avisa', lic('B', 'B', null), 'avisa');
igual('vence ese mismo día', lic('B', 'B', d(2026,12,17)), null);
igual('vencida el día antes', lic('B', 'B', d(2026,12,16)), 'impide');
igual('vencida aunque falte el dato del vehículo', lic('B', '', d(2026,12,16)), 'impide');
var sl = sugerirAsignacion(pedido('09:00', '11:00', 2), [veh('V1', 4, { aceptadas: 'A2' })], [C[0], cond('Eva', 'V9', { clases: 'A3' })], [], U);
igual('sugiere solo con licencia adecuada', pares(sl), ['Eva/V1']);
igual('explica el descarte por licencia', sl.descartes.map(function (x) { return x.quien; }), ['V1 con Ana']);

igual('marca la licencia comprobada', sugerirAsignacion(pedido('09:00', '11:00', 2), [V[0]], [C[0]], [], U).opciones[0].licenciaOk, true);
igual('marca la licencia sin registrar', sugerirAsignacion(pedido('09:00', '11:00', 2), [V[0]], [cond('Ana', 'V1', { clases: '' })], [], U).opciones[0].licenciaOk, false);
igual('marca el vehículo sin registrar', sugerirAsignacion(pedido('09:00', '11:00', 2), [veh('V1', 4, { aceptadas: '' })], [C[0]], [], U).opciones[0].licenciaOk, false);

// Ausencias
var AU = [{ id: 'A-001', conductor: 'Ana', desde: d(2026,12,17), hasta: d(2026,12,18), jornada: 'Todo el día' }, { id: 'A-002', conductor: 'Luis', desde: d(2026,12,17), hasta: d(2026,12,17), jornada: 'Mañana' }];
function aus(n, f, a, b) { var x = ausenciaEn(AU, n, f, { ini: aMinutos(a), fin: aMinutos(b) }); return x && x.id; }
igual('ausente primer día', aus('Ana', d(2026,12,17), '09:00', '11:00'), 'A-001');
igual('ausente último día', aus('Ana', d(2026,12,18), '09:00', '11:00'), 'A-001');
igual('presente al volver', aus('Ana', d(2026,12,19), '09:00', '11:00'), null);
igual('ausente media jornada', aus('Luis', d(2026,12,17), '09:00', '11:00'), 'A-002');
igual('presente en la otra media jornada', aus('Luis', d(2026,12,17), '14:00', '17:30'), null);
igual('salida que cruza la media jornada', aus('Luis', d(2026,12,17), '12:00', '16:00'), 'A-002');
igual('ausencia al revés', validarAusencia({ conductor: 'Ana', desde: d(2026,12,20), hasta: d(2026,12,19), jornada: 'Tarde' }, []) !== null, true);
igual('ausencia repetida', validarAusencia({ conductor: 'Ana', desde: d(2026,12,18), hasta: d(2026,12,22), jornada: 'Todo el día' }, AU) !== null, true);
igual('otra media jornada es válida', validarAusencia({ conductor: 'Luis', desde: d(2026,12,17), hasta: d(2026,12,17), jornada: 'Tarde' }, AU), null);
igual('no sugiere a un ausente', pares(sugerirAsignacion(pedido('09:00', '11:00', 2), V, [cond('Ana', 'V1', { ausente: true }), C[1]], [], U)), ['Luis/V2']);
var conAct = pedido('09:00', '11:00', 2); conAct.conductorActual = 'Luis'; conAct.patenteActual = 'V2';
igual('reemplazo de vehículo conserva al conductor', pares(sugerirAsignacion(conAct, [V[0], veh('V2', 4, { operativo: false })], C, [], U))[0], 'Luis/V1');
igual('marca objeción si hay que mover un programa', sugerirAsignacion(pedido('09:00', '11:00', 2), [V[0]], [C[0]], [bA], U).opciones[0].objecion, true);

// Siguiente paso del conductor
function paso(ahora, x) { var e = { ahora: aMinutos(ahora), finJornada: 1050, jornada: { entrada: '08:30' }, enCurso: null, salidas: [], bloques: [] }; for (var k in x) e[k] = x[k]; return siguientePaso(e); }
var M = { i: 0, ini: 510, fin: 780 }, T = { i: 1, ini: 840, fin: 1050 };
igual('paso: iniciar jornada', paso('08:20', { jornada: null, bloques: [M] }), { accion: 'entrada' });
igual('paso: bloque', paso('08:40', { bloques: [T, M] }), { accion: 'bloque', i: 0 });
igual('paso: bloque pasado se omite', paso('15:10', { bloques: [M, T] }), { accion: 'bloque', i: 1 });
igual('paso: salida antes que bloque', paso('08:40', { bloques: [T], salidas: [{ id: 'S-1', ini: 600 }] }), { accion: 'salida', id: 'S-1' });
igual('paso: en viaje', paso('10:00', { enCurso: { id: 'V' }, bloques: [T] }), { accion: 'llegar' });
igual('paso: colación', paso('13:05', { bloques: [T] }), { accion: 'inicioColacion' });
igual('paso: salida próxima antes que colación', paso('13:05', { salidas: [{ id: 'S-1', ini: 810 }] }), { accion: 'salida', id: 'S-1' });
igual('paso: terminar colación', paso('13:40', { jornada: { entrada: '08:30', inicioColacion: '13:00' } }), { accion: 'finColacion' });
igual('paso: sin nada pendiente', paso('10:00', {}), { accion: 'otro' });
igual('paso: terminar jornada', paso('17:31', {}), { accion: 'terminar' });
igual('paso: jornada cerrada', paso('18:00', { jornada: { entrada: '08:30', salida: '17:40' } }), { accion: 'fin' });

// Ficha del conductor
igual('rut con puntos', limpiarRut('12.345.678-5'), '12345678-5');
igual('rut con k', limpiarRut('1.000.005-k'), '1000005-K');
igual('rut dígito errado', limpiarRut('12.345.678-9'), null);
igual('rut incompleto', limpiarRut('123'), null);
igual('teléfono con +56', limpiarTelefono('+56 9 1234 5678'), '912345678');
igual('teléfono corto', limpiarTelefono('1234 5678'), null);
igual('edad antes del cumpleaños', edadEn(d(1980,12,20), d(2026,12,19)), 45);
igual('edad el día del cumpleaños', edadEn(d(1980,12,20), d(2026,12,20)), 46);
igual('cumpleaños hoy', diasParaCumple(d(1980,12,20), d(2026,12,20)), 0);
igual('cumpleaños cruza el año', diasParaCumple(d(1980,1,2), d(2026,12,30)), 3);
igual('nacido el 29 de febrero', diasParaCumple(d(1984,2,29), d(2027,2,27)), 2);

igual('nombre con tildes', limpiarNombre('  María José   Núñez '), 'María José Núñez');
igual('nombre que parece fórmula', limpiarNombre('=HYPERLINK("x")'), null);
igual('clases ordenadas y sin repetir', limpiarClases('b, A2,B'), 'A2, B');
igual('clase inexistente', limpiarClases('B, Z9'), null);

// Utilidades
igual('aMinutos', aMinutos('08:30'), 510);
igual('aHora', aHora(1261), '21:01');
igual('isoFecha', isoFecha(d(2027,1,4)), '2027-01-04');

console.log(total + ' pruebas, ' + fallas + ' fallas');
fallas === 0 ? 'OK' : 'FALLAS';
