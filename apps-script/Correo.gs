/** Correos del portal. Se envían desde la cuenta que publica la aplicación. */

function avisar(para, asunto, cuerpoHtml) {
  var destinos = (Array.isArray(para) ? para : String(para || '').split(','))
    .map(function (c) { return String(c).trim(); }).filter(function (c) { return c.indexOf('@') > 0; });
  if (!destinos.length) return false;
  var url = umbrales().urlPortal;
  var html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1d2733;max-width:560px">' +
    '<p style="font-size:12px;color:#5b6b7c;margin:0 0 12px">' + NOMBRE_PORTAL + ' · ' + MUNICIPALIDAD + '</p>' +
    cuerpoHtml +
    (url ? '<p style="margin-top:20px"><a href="' + url + '" style="color:#1f3a5f">Abrir el portal</a></p>' : '') +
    '<p style="font-size:11px;color:#8a97a5;margin-top:24px">Mensaje automático. No responda a este correo.</p></div>';
  try {
    MailApp.sendEmail({ to: destinos.join(','), subject: asunto, htmlBody: html, name: NOMBRE_PORTAL });
    return true;
  } catch (e) {
    console.error('No se pudo enviar correo: ' + e.message);
    return false;
  }
}

function correosCoordinacion() {
  var lista = leer('Usuarios').filter(function (u) { return u.perfil === PERFILES.COORDINACION; }).map(function (u) { return String(u.correo); });
  var extra = String(umbrales().correoCoordinacion || '').split(',');
  return lista.concat(extra).filter(function (c, i, a) { return c && c.indexOf('@') > 0 && a.indexOf(c) === i; });
}

function correoConductor(nombre) {
  var c = buscar('Conductores', 'nombre', nombre);
  return c ? String(c.correo || '') : '';
}

function esc(t) {
  return String(t === null || t === undefined ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
