/** Configuración general y esquema de la planilla del Portal DIDECO. */

var ZONA = 'America/Santiago';
var DOMINIO = 'munirengo.cl';
var NOMBRE_PORTAL = 'Portal de Conductores DIDECO';
var MUNICIPALIDAD = 'Ilustre Municipalidad de Rengo';
var DIRECCION = 'Dirección de Desarrollo Comunitario';

var PERFILES = { COORDINACION: 'Coordinación', DIRECCION: 'Dirección', CONDUCTOR: 'Conductor', SOLICITANTE: 'Solicitante' };

var ESTADOS_SOLICITUD = ['Pendiente', 'Aprobada', 'Rechazada', 'Cancelada', 'Realizada'];
var ESTADOS_OT = ['Por cotizar', 'Orden de compra emitida', 'En taller', 'Cerrada'];
var ESTADOS_DOC = ['Borrador', 'Revisado', 'Firmado', 'Anulado'];

/** Columnas de cada pestaña. La primera fila de cada pestaña repite estos nombres. */
var ESQUEMA = {
  Flota: ['patente', 'tipo', 'marcaModelo', 'estado', 'ubicacion', 'tag', 'capacidad', 'licenciaRequerida',
    'kmActual', 'kmUltimaMantencion', 'fechaUltimaMantencion', 'revisionVence', 'soapVence', 'permisoVence',
    'ultimoFolio', 'notas'],
  Conductores: ['nombre', 'correo', 'calidadJuridica', 'patenteHabitual', 'claseLicencia', 'licenciaVence',
    'topeDiurnas', 'topeNocturnas', 'activo'],
  Fichas: ['conductor', 'rut', 'telefono', 'nacimiento', 'emergenciaNombre', 'emergenciaParentesco', 'emergenciaTelefono', 'hojaVidaFecha'],
  Archivos_conductor: ['id', 'conductor', 'tipo', 'fecha', 'formato', 'archivoId', 'subidoPor'],
  // Lo que envía cada conductor espera aquí hasta que Coordinación lo aprueba
  Envios_ficha: ['conductor', 'version', 'enviado', 'estado', 'nota', 'rut', 'telefono', 'nacimiento', 'emergenciaNombre', 'emergenciaParentesco',
    'emergenciaTelefono', 'claseLicencia', 'licenciaVence', 'hojaVidaFecha'],
  Archivos_enviados: ['id', 'conductor', 'tipo', 'fecha', 'formato', 'archivoId', 'subidoPor'],
  Usuarios: ['correo', 'nombre', 'perfil', 'unidad'],
  Calendarizacion: ['dia', 'bloque', 'unidad', 'conductor'],
  Solicitudes: ['id', 'recibida', 'solicitante', 'correoSolicitante', 'unidad', 'motivo', 'destino', 'fueraComuna',
    'fecha', 'salida', 'regreso', 'pasajeros', 'acompanantes', 'estado', 'patente', 'conductor', 'avisos', 'reglas',
    'documentos', 'motivoRechazo', 'vistoBuenoDirector', 'resueltaPor', 'resueltaEl'],
  Viajes: ['id', 'idSolicitud', 'fecha', 'conductor', 'patente', 'unidad', 'destino', 'motivo', 'horaSalida',
    'kmSalida', 'horaLlegada', 'kmLlegada', 'km', 'novedad', 'novedadMecanica', 'idOT', 'estado'],
  Jornadas: ['id', 'fecha', 'conductor', 'entrada', 'inicioColacion', 'finColacion', 'colacionMin', 'salida',
    'diurnasMin', 'nocturnasMin', 'observacion'],
  Mantenciones: ['id', 'patente', 'fecha', 'km', 'tipo', 'descripcion', 'idOT'],
  Ordenes_trabajo: ['id', 'patente', 'origen', 'descripcion', 'estado', 'proveedor', 'ordenCompra', 'costo',
    'apertura', 'cierre'],
  Fotos: ['id', 'fecha', 'patente', 'conductor', 'angulo', 'km', 'url'],
  Materiales: ['id', 'fecha', 'conductor', 'implemento', 'cantidad', 'estado', 'observacion'],
  Documentos: ['id', 'creado', 'tipo', 'titulo', 'referencia', 'reglas', 'estado', 'url', 'docId', 'revisadoPor'],
  Feriados: ['fecha', 'nombre'],
  Ausencias: ['id', 'conductor', 'desde', 'hasta', 'jornada', 'tipo', 'registradaPor'],
  Reemplazos: ['id', 'fecha', 'bloque', 'unidad', 'titular', 'conductor', 'patente', 'creadoPor'],
  Umbrales: ['clave', 'valor', 'descripcion'],
  Registro: ['fecha', 'usuario', 'accion', 'detalle']
};

/** Prefijo de identificador por pestaña. */
var PREFIJOS = { Solicitudes: 'S-', Viajes: 'V-', Jornadas: 'J-', Mantenciones: 'M-', Ordenes_trabajo: 'OT-',
  Fotos: 'F-', Materiales: 'MT-', Documentos: 'D-', Ausencias: 'A-', Reemplazos: 'R-', Archivos_conductor: 'AC-', Archivos_enviados: 'AE-' };

var TIPOS_AUSENCIA = ['Vacaciones', 'Permiso administrativo', 'Licencia médica', 'Capacitación', 'Otra'];

/** Columnas que se guardan como fecha (el resto de horas se guarda como texto HH:mm). */
var COLUMNAS_FECHA = ['fechaUltimaMantencion', 'revisionVence', 'soapVence', 'permisoVence', 'licenciaVence',
  'recibida', 'fecha', 'apertura', 'cierre', 'creado', 'resueltaEl', 'desde', 'hasta', 'nacimiento', 'hojaVidaFecha', 'enviado'];

var DESCRIPCION_UMBRALES = {
  topeAlerta: 'Alerta al porcentaje del tope de horas extras (0,8 = 80 %)',
  descansoH: 'Descanso mínimo entre jornadas (h). Validar con Recursos Humanos',
  salidaMaxH: 'Duración máxima de una salida (h). Sobre este valor se sugiere relevo',
  mantKm: 'Intervalo de mantención (km)',
  mantMeses: 'Intervalo de mantención (meses), lo que ocurra primero',
  mantAviso: 'Aviso de mantención (porcentaje del intervalo)',
  anticipacionDias: 'Anticipación mínima de solicitudes (días)',
  vencimientoAvisoDias: 'Días de aviso antes del vencimiento de revisión, SOAP y permiso',
  jornadaInicio: 'Inicio de la jornada ordinaria (HH:MM)',
  jornadaFinLunJue: 'Término de la jornada ordinaria de lunes a jueves',
  jornadaFinVie: 'Término de la jornada ordinaria del viernes',
  bloqueMananaHasta: 'Término del bloque de la mañana en la calendarización',
  bloqueTardeDesde: 'Inicio del bloque de la tarde en la calendarización',
  nocturnaDesde: 'Inicio de horas extras nocturnas. Validar con Recursos Humanos',
  nocturnaHasta: 'Término de horas extras nocturnas',
  permisoDesde: 'Regla 2: regreso después de esta hora requiere permiso de circulación',
  viernesFindeDesde: 'Regla 3: el viernes después de esta hora rige el permiso de fin de semana',
  directorNombre: 'Nombre del Director de Desarrollo Comunitario',
  directorIniciales: 'Iniciales para el pie de memorándum',
  dafNombre: 'Nombre de la Directora o Director de Administración y Finanzas',
  dafCargo: 'Cargo de destino de los memorándums a DAF',
  correoCoordinacion: 'Correo que recibe las alertas diarias (separe varios con coma)',
  urlPortal: 'Dirección de la aplicación web (se completa al publicar)'
};

var CONFIG_POR_DEFECTO = {
  directorNombre: 'NOMBRE DEL DIRECTOR DIDECO',
  directorIniciales: 'XXX/xxx',
  dafNombre: '[NOMBRE]',
  dafCargo: 'DIRECTORA DE ADMINISTRACIÓN Y FINANZAS (S)',
  correoCoordinacion: '',
  urlPortal: ''
};
