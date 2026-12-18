"""Arma tests/vista-previa.html: la interfaz real + el código del servidor sobre el simulador."""
import pathlib, re

base = pathlib.Path(__file__).resolve().parent.parent
src = base / 'apps-script'
index = (src / 'Index.html').read_text(encoding='utf-8')

def incluir(m):
    return (src / (m.group(1) + '.html')).read_text(encoding='utf-8')

html = re.sub(r"<\?!= incluir\('(\w+)'\); \?>", incluir, index)
servidor = '\n'.join((src / f).read_text(encoding='utf-8') for f in sorted(p.name for p in src.glob('*.gs')))
simulador = (base / 'tests' / 'simulador.js').read_text(encoding='utf-8')

barra = """
<div id="sim" style="position:fixed;top:0;right:0;z-index:50;background:#1D2125;color:#fff;font:12px system-ui;padding:6px 10px;border-bottom-left-radius:8px">
  Vista previa con datos de demostración · ver como:
  <select id="sim-u" style="font-size:12px">
    <option value="coordinacion.dideco@munirengo.cl">Coordinación</option>
    <option value="director.dideco@munirengo.cl">Dirección</option>
    <option value="pedro.munoz@munirengo.cl">Conductor (Pedro Muñoz)</option>
    <option value="funcionaria@munirengo.cl">Solicitante</option>
  </select>
</div>
<script>
document.getElementById('sim-u').onchange = function () { SIM.usuario = this.value; $app.innerHTML = ''; iniciar(); };
</script>"""

html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">')
html = html.replace('<script>var USUARIO = <?!= usuario ?>;</script>',
    '<script>' + simulador + '\n' + servidor + '\ninstalarSimulado();\nvar USUARIO = usuarioActual();</script>' + barra)
assert '<?' not in html, 'quedó una etiqueta de plantilla sin reemplazar'
(base / 'tests' / 'vista-previa.html').write_text(html, encoding='utf-8')
print('tests/vista-previa.html', len(html) // 1024, 'KB')
