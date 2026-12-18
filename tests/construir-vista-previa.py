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
<div id="sim" class="demo-barra" role="region" aria-label="Demostración"><span>Demostración con datos de ejemplo · viendo como <b>Coordinación</b></span><button type="button" data-cambiar>Cambiar de rol</button><button type="button" data-guia>Recorrido guiado</button></div>"""
extras = (base / 'tests' / 'demo-extras.html').read_text(encoding='utf-8')

html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">')
html = html.replace('<body>', '<body><script>' + simulador + '\n' + servidor + '\ninstalarSimulado();</script>' + barra, 1)
html = html.replace('</body>', extras + '</body>')
assert '<?' not in html, 'quedó una etiqueta de plantilla sin reemplazar'
(base / 'tests' / 'vista-previa.html').write_text(html, encoding='utf-8')
print('tests/vista-previa.html', len(html) // 1024, 'KB')
