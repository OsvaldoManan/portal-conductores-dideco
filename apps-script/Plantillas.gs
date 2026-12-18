/**
 * Crea las plantillas de Google Docs de los formatos oficiales, en Times New Roman, blanco y negro.
 * Los marcadores {{campo}} se reemplazan al generar cada documento. Las plantillas se pueden
 * editar libremente en Drive, siempre que se conserven los marcadores.
 */

var PLANTILLAS = {
  salida: 'Solicitud de salida e informe diario',
  permiso: 'Permiso de circulación',
  cometido: 'Solicitud de cometido',
  bitacora: 'Bitácora del conductor',
  memo_bitacoras: 'Memorándum de bitácoras a DAF',
  memo_horas: 'Memorándum de horas extras a DAF',
  memo_tag: 'Memorándum de devolución de TAG'
};

function crearPlantillas(carpeta) {
  var ids = {};
  for (var tipo in PLANTILLAS) {
    var existente = carpeta.getFilesByName('Plantilla · ' + PLANTILLAS[tipo]);
    if (existente.hasNext()) { ids[tipo] = existente.next().getId(); continue; }
    var doc = DocumentApp.create('Plantilla · ' + PLANTILLAS[tipo]);
    var cuerpo = doc.getBody();
    cuerpo.setMarginTop(42).setMarginBottom(42).setMarginLeft(56).setMarginRight(56);
    _encabezado(cuerpo, tipo === 'cometido' ? ['DIRECCIÓN DE ADM. Y FINANZAS', 'DEPTO. DE RECURSOS HUMANOS'] : ['DIRECCIÓN DE DESARROLLO COMUNITARIO']);
    _CONTENIDO[tipo](cuerpo);
    _pie(cuerpo);
    _estiloBase(cuerpo);
    var primero = cuerpo.getChild(0);
    if (primero.getType() === DocumentApp.ElementType.PARAGRAPH && primero.asParagraph().getText() === '') primero.removeFromParent();
    doc.saveAndClose();
    var archivo = DriveApp.getFileById(doc.getId());
    archivo.moveTo(carpeta);
    ids[tipo] = doc.getId();
  }
  return ids;
}

/** Aplica formato de texto a un párrafo mediante atributos. */
function _f(p, o) {
  var a = {};
  if (o.b !== undefined) a[DocumentApp.Attribute.BOLD] = o.b;
  if (o.t) a[DocumentApp.Attribute.FONT_SIZE] = o.t;
  if (o.i !== undefined) a[DocumentApp.Attribute.ITALIC] = o.i;
  if (o.color) a[DocumentApp.Attribute.FOREGROUND_COLOR] = o.color;
  p.setAttributes(a);
  return p;
}

function _blob(b64, nombre) { return Utilities.newBlob(Utilities.base64Decode(b64), 'image/png', nombre); }

function _encabezado(cuerpo, unidades) {
  var t = cuerpo.appendTable([['', '', '']]);
  t.setBorderWidth(0);
  var c0 = t.getCell(0, 0), c1 = t.getCell(0, 1), c2 = t.getCell(0, 2);
  c0.setWidth(70); c2.setWidth(110);
  c0.getChild(0).asParagraph().appendInlineImage(_blob(LOGO_ESCUDO, 'escudo.png')).setWidth(54).setHeight(54);
  c2.getChild(0).asParagraph().setAlignment(DocumentApp.HorizontalAlignment.RIGHT)
    .appendInlineImage(_blob(LOGO_CONTIGO, 'contigo.png')).setWidth(96).setHeight(96 * 0.6);
  var p = c1.getChild(0).asParagraph();
  p.setText('ILUSTRE MUNICIPALIDAD DE RENGO');
  _f(p, { b: true });
  unidades.forEach(function (u) { _f(c1.appendParagraph(u), { b: false }); });
  [c0, c1, c2].forEach(function (c) { c.setVerticalAlignment(DocumentApp.VerticalAlignment.CENTER); });
  cuerpo.appendParagraph('');
}

function _titulo(cuerpo, texto) {
  _f(cuerpo.appendParagraph(texto).setAlignment(DocumentApp.HorizontalAlignment.CENTER), { b: true, t: 13 });
  _f(cuerpo.appendParagraph(''), { b: false, t: 11 });
}

function _texto(cuerpo, texto, opciones) {
  var p = _f(cuerpo.appendParagraph(texto), { b: !!(opciones && opciones.negrita), t: (opciones && opciones.tam) || 11 });
  p.setAlignment(opciones && opciones.centro ? DocumentApp.HorizontalAlignment.CENTER : DocumentApp.HorizontalAlignment.JUSTIFY);
  return p;
}

/** Tabla de dos columnas: etiqueta en negrita y valor. */
function _campos(cuerpo, filas) {
  var t = cuerpo.appendTable(filas);
  t.setBorderColor('#000000');
  for (var i = 0; i < t.getNumRows(); i++) {
    var fila = t.getRow(i);
    for (var j = 0; j < fila.getNumCells(); j++) {
      _f(fila.getCell(j).setPaddingTop(3).setPaddingBottom(3).getChild(0).asParagraph(), { b: j % 2 === 0, t: 10 });
    }
  }
  cuerpo.appendParagraph('');
  return t;
}

function _firmas(cuerpo, nombres) {
  cuerpo.appendParagraph('');
  cuerpo.appendParagraph('');
  var t = cuerpo.appendTable([nombres.map(function () { return '______________________'; }), nombres]);
  t.setBorderWidth(0);
  for (var i = 0; i < 2; i++) for (var j = 0; j < nombres.length; j++) {
    _f(t.getCell(i, j).getChild(0).asParagraph().setAlignment(DocumentApp.HorizontalAlignment.CENTER), { t: 9, b: i === 1 });
  }
}

function _pie(cuerpo) {
  cuerpo.appendParagraph('');
  _f(cuerpo.appendParagraph('{{pie}}'), { t: 8, i: true, color: '#555555' });
}

function _estiloBase(cuerpo) {
  cuerpo.editAsText().setFontFamily('Times New Roman');
}

var _CONTENIDO = {
  permiso: function (c) {
    _titulo(c, 'PERMISO DE CIRCULACIÓN N.º ________ /');
    _texto(c, 'De conformidad con las atribuciones que me confiere el artículo 56.º de la Ley N.º 18.695, de 1989, Orgánica Constitucional de Municipalidades, se autoriza la circulación del siguiente vehículo municipal, para que en los días y horas señaladas, cumpla con el cometido que se indica.');
    c.appendParagraph('');
    _campos(c, [
      ['TIPO DE VEHÍCULO', '{{tipo}}', 'MARCA', '{{marca}}'],
      ['PLACA', '{{patente}}', 'CONDUCTOR', '{{conductor}}'],
      ['CALIDAD JURÍDICA', '{{calidad}}', 'DÍA(S) AUTORIZADO(S)', '{{dias}}'],
      ['HORAS DESDE', '{{desde}}', 'HASTA', '{{hasta}}'],
      ['LUGAR', '{{lugar}}', 'COMETIDO', '{{cometido}}']
    ]);
    _texto(c, 'La presente autorización es válida sólo para el vehículo señalado y en los días indicados.');
    _texto(c, 'Anótese el registro de permiso, comuníquese a los interesados y archívese.');
    c.appendParagraph(''); c.appendParagraph('');
    _texto(c, 'POR ORDEN DEL SEÑOR ALCALDE', { negrita: true, centro: true });
    c.appendParagraph('');
    _texto(c, 'Distribución', { negrita: true, tam: 9 });
    ['Original vehículo municipal', '1.ª copia archivo Depto. Administración', '2.ª copia unidad solicitante']
      .forEach(function (l) { _texto(c, l, { tam: 9 }); });
  },

  salida: function (c) {
    _titulo(c, 'SOLICITUD DE SALIDA DE VEHÍCULO MUNICIPAL N.º ______ /');
    _texto(c, 'Fecha {{fechaHoy}}');
    c.appendParagraph('');
    _campos(c, [
      ['VEHÍCULO', '{{tipo}}', 'PATENTE', '{{patente}}'],
      ['DESTINO', '{{destino}}', 'COMISIÓN', '{{comision}}'],
      ['FECHA DE SALIDA', '{{fechaSalida}}', 'KILOMETRAJE', '{{kmSalida}}'],
      ['HORA DE SALIDA', '{{horaSalida}}', 'HORA DE REGRESO', '{{horaRegreso}}'],
      ['CONDUCTOR', '{{conductor}}', 'OBSERVACIONES', '{{observaciones}}']
    ]);
    _firmas(c, ['DIRECTOR', 'Autorizada por el Departamento de Adquisiciones y Mayordomía']);
    _texto(c, 'SALIDA AUTORIZADA CON FECHA ____________');
    c.appendParagraph('');
    _titulo(c, 'INFORME DIARIO VEHÍCULO');
    _campos(c, [
      ['VEHÍCULO', '{{tipo}}', 'PLACA', '{{patente}}'],
      ['INFORME', '{{informe}}', 'NOMBRE CHOFER', '{{conductor}}']
    ]);
    _firmas(c, ['FIRMA CHOFER']);
  },

  cometido: function (c) {
    _titulo(c, 'SOLICITUD DE COMETIDO · Art. 75 Ley N.º 18.883');
    _texto(c, '[  ] CONVENIOS C/ INSTITUCIONES     [X] PROGRAMAS     [  ] ESTUDIOS O PROYECTOS', { centro: true, tam: 9 });
    _texto(c, 'DECRETO ALCALDICIO N.º ________ /', { negrita: true });
    c.appendParagraph('');
    _campos(c, [
      ['A: Funcionario(a)', '{{funcionario}}'],
      ['De:', 'DIRECTOR DESARROLLO COMUNITARIO'],
      ['Grado y planta', '[  ]'],
      ['R.U.T. N.º', '[  ]']
    ]);
    _texto(c, 'Comunico a usted, que se le ha designado para que cumpla con el siguiente cometido:');
    _texto(c, '{{motivo}}', { negrita: true });
    c.appendParagraph('');
    _campos(c, [
      ['LUGAR', '{{lugar}}', 'EL DÍA', '{{dia}}'],
      ['MAÑANA DESDE', '{{mananaDesde}}', 'HASTA', '{{mananaHasta}}'],
      ['TARDE DESDE', '{{tardeDesde}}', 'HASTA', '{{tardeHasta}}'],
      ['USO DE VEHÍCULO, CHOFER', '{{conductor}}', 'PLACA', '{{patente}}']
    ]);
    _texto(c, '[  ] CON DERECHO A VIÁTICO O REEMBOLSO GTOS. ALIMENTACIÓN     [  ] SIN DERECHO A VIÁTICO     [  ] PASAJES U OTROS', { tam: 9 });
    _firmas(c, ['JEFE DIRECTO', 'FUNCIONARIO', 'CHOFER', 'DIRECTOR']);
    c.appendParagraph('');
    _texto(c, 'DECRETO ALCALDICIO N.º ________ / (MP)     FECHA ____________', { tam: 9 });
    _texto(c, 'VISTOS, CONSIDERANDO y DECRETO se completan en Recursos Humanos. La presente Solicitud de Cometido autorizada por el Jefe Directo y/o Director.', { tam: 9 });
  },

  bitacora: function (c) {
    _titulo(c, 'BITÁCORA DEL CONDUCTOR · MES {{mes}}');
    _campos(c, [['CONDUCTOR', '{{conductor}}']]);
    _texto(c, '{{tabla}}');
    _firmas(c, ['CONDUCTOR', 'COORDINACIÓN DIDECO']);
  },

  memo_bitacoras: function (c) { _memo(c, 'Junto con saludar, envío a usted bitácoras de los vehículos de la Dirección de Desarrollo Comunitario, correspondiente al mes de {{mes}}.'); },
  memo_horas: function (c) { _memo(c, 'Junto con saludar, envío a usted reporte de horas extras correspondiente al mes de {{mes}}, del personal de planta y contrata de la Dirección de Desarrollo Comunitario.', true); },
  memo_tag: function (c) { _memo(c, 'Junto con saludar, informo a usted que los siguientes vehículos de la Dirección de Desarrollo Comunitario no registraron movimiento durante el mes de {{mes}} y mantienen dispositivo TAG asignado, por lo que se propone su devolución:'); }
};

function _memo(c, intro, conTabla) {
  _titulo(c, 'MEMORÁNDUM N.º ______ /');
  _texto(c, 'RENGO, {{fecha}}');
  c.appendParagraph('');
  _texto(c, 'A:      {{dafCargo}}', { negrita: true });
  _texto(c, '          {{daf}}', { negrita: true });
  _texto(c, 'DE:    DIRECTOR DE DESARROLLO COMUNITARIO', { negrita: true });
  _texto(c, '          {{director}}', { negrita: true });
  c.appendParagraph('');
  _texto(c, intro);
  c.appendParagraph('');
  _texto(c, '{{lineas}}');
  if (conTabla) {
    c.appendParagraph('');
    _texto(c, 'Detalle de horas extras, generado a partir de los registros de jornada y de las salidas cerradas en el portal:');
    _texto(c, '{{tabla}}');
  }
  c.appendParagraph('');
  _texto(c, 'Lo anterior para su conocimiento y trámites correspondientes.');
  _texto(c, 'Saluda atentamente,');
  c.appendParagraph(''); c.appendParagraph('');
  _texto(c, '{{director}}', { negrita: true, centro: true });
  _texto(c, 'DIRECTOR DE DESARROLLO COMUNITARIO', { centro: true });
  c.appendParagraph('');
  _texto(c, '{{iniciales}}', { tam: 8 });
}
