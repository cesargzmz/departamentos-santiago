/* Extractor de anuncios para la actualización diaria.
   Se ejecuta en Chrome con javascript_tool:
   - en una pestaña de https://www.portalinmobiliario.com  -> await extraer('pi')
   - en una pestaña de https://www.toctoc.com               -> await extraer('toctoc')
   Deja el resultado en window.EXTRACCION y lo muestra en un <pre> para leerlo con get_page_text.
   Formato de cada fila (separada por |):
   ID|comuna|sector|titulo|tipo|m2|arriendo|minutos|como|bici|lat|lng|fuente|url            */
(() => {
const CFG = { maximo: 450000, minimo: 200000, fac: [-33.4981301, -70.6145412], pie: 4.8, factor: 1.25,
  espera: 3, porEst: 2, salida: 5, transbordo: 6, bici: 15, maxMin: 35 };
const EST = { 'Camino Agrícola': [-33.4918, -70.6175, 1], 'Carlos Valdovinos': [-33.4864, -70.6192, 2],
  'Rodrigo de Araya': [-33.477516, -70.622314, 3], 'Ñuble': [-33.46719, -70.62519, 4],
  'Irarrázaval': [-33.453135, -70.628929, 5], 'Estadio Nacional': [-33.4625387, -70.6065579, 4],
  'Pedrero': [-33.508, -70.6124, 1], 'San Joaquín': [-33.4992462, -70.6158507, 0] };
const ALZA = /primer(o)?s?\s+\d+\s+mes|primeros\s+(dos|tres|cuatro|seis|\d+)\s+mes|\d\s*primeros\s*meses|despu[eé]s\s+del?\s+\w+\s+mes|reajuste\s+mensual|\bUF\b|semestral|precio\s+promocional|valor\s+promocional|tercer mes|3er\.? mes|segundo mes|desde el \w+ mes|trimestral|cada 6 meses/i;
const EXCL = /\[PROMO\]|pieza|habitaci[oó]n|busco|oficina|local comercial/i;
const km = (a, b) => { const R = 6371, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const trayecto = (lat, lng) => { const p = [lat, lng], c = CFG; let m = { min: km(p, c.fac) * c.factor / c.pie * 60, como: 'Caminando' };
  for (const n in EST) { const s = EST[n]; if (!s[2]) continue; const pie = km(p, s) * c.factor / c.pie * 60;
    const t = pie + c.espera + s[2] * c.porEst + (n === 'Estadio Nacional' ? c.transbordo : 0) + c.salida;
    if (t < m.min - 1) m = { min: t, como: Math.round(pie) + ' min a pie a Metro ' + n + ', Línea ' + (n === 'Estadio Nacional' ? '6 y 5' : '5') }; }
  const cer = Object.keys(EST).sort((a, b) => km(p, EST[a]) - km(p, EST[b]))[0];
  return { min: Math.round(m.min), como: m.como, bici: Math.round(km(p, c.fac) * c.factor / c.bici * 60), sector: 'Metro ' + cer }; };
const enZona = (lat, lng) => lat < -33.445 && lat > -33.515 && lng > -70.64 && lng < -70.59;
const limpio = s => String(s || '').replace(/[|\n\r]+/g, ' ').trim().slice(0, 60);
const fila = o => { const t = trayecto(o.lat, o.lng); if (t.min > CFG.maxMin) return null;
  return [o.id, o.comuna, t.sector, limpio(o.titulo), o.tipo || '', o.m2 || '', o.precio, t.min, t.como, t.bici, o.lat.toFixed(6), o.lng.toFixed(6), o.fuente, o.url].join('|'); };
function arr(h, k) { const s = h.indexOf(k); if (s < 0) return null; const i = h.indexOf('[', s); let d = 0, q = false, e = false;
  for (let j = i; j < h.length; j++) { const c = h[j]; if (q) { if (e) e = false; else if (c === '\\') e = true; else if (c === '"') q = false; continue; }
    if (c === '"') q = true; else if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') { d--; if (d === 0) return JSON.parse(h.slice(i, j + 1)); } } return null; }
function resultadosPI(h) { let pos = -1; while ((pos = h.indexOf('"results":[', pos + 1)) >= 0) { const R = arr(h.slice(pos), '"results":[');
    if (R && R[0] && R[0].polycard) return R; } return []; }
async function pi() { const out = [], avisos = [], vistos = new Set();
  const comunas = { 'nunoa-metropolitana': 'Ñuñoa', 'macul-metropolitana': 'Macul', 'san-joaquin-metropolitana': 'San Joaquín' };
  for (const slug in comunas) { for (let desde = 1; desde <= 1000; desde += 100) {
      const u = '/arriendo/departamento/' + slug + '/_PriceRange_' + CFG.minimo + 'CLP-' + CFG.maximo + 'CLP' + (desde > 1 ? '_Desde_' + desde : '') + '_DisplayType_M';
      let R = []; try { R = resultadosPI(await (await fetch(u)).text()); } catch (e) { avisos.push('PI ' + comunas[slug] + ': ' + e.message); break; }
      if (!R.length) break;
      for (const r of R) { const p = r.polycard, md = p.metadata; const id = 'MLC-' + String(md.id).replace(/\D/g, '');
        if (vistos.has(id)) continue; vistos.add(id);
        const comp = {}; (p.components || []).forEach(c => comp[c.type] = c[c.type]);
        const pr = comp.price && comp.price.current_price; if (!pr || pr.currency !== 'CLP') continue;
        const precio = Number(pr.value), lat = Number(md.latitude), lng = Number(md.longitude);
        const titulo = comp.title ? comp.title.text : '';
        if (!precio || precio < CFG.minimo || precio > CFG.maximo || !enZona(lat, lng) || EXCL.test(titulo)) continue;
        const at = ((comp.attributes_list || {}).texts || []).join(' ');
        const dm = at.match(/(\d+)\s*dormitorio/); const mm = at.match(/(\d+)\s*m²/);
        const tipo = /estudio|monoambiente/i.test(at + ' ' + titulo) ? 'Estudio' : dm ? dm[1] + 'D' : '';
        const url = 'https://' + String(md.url || '').replace(/^https?:\/\//, '').split('#')[0].split('?')[0];
        out.push({ id, comuna: comunas[slug], titulo, tipo, m2: mm ? Number(mm[1]) : '', precio, lat, lng, fuente: 'Portal Inmobiliario', url });
        if (comp.price.prefix && /desde/i.test(comp.price.prefix.text || '')) out[out.length - 1].titulo = 'Desde: ' + titulo; }
      if (R.length < 100) break; } }
  return { filas: out.map(fila).filter(Boolean), vistos: [...vistos], avisos }; }
async function toctoc() { const out = [], avisos = [], vistos = [];
  const comunas = { 'nunoa': 'Ñuñoa', 'macul': 'Macul', 'san-joaquin': 'San Joaquín' };
  for (const slug in comunas) { let props = [];
    try { const h = await (await fetch('/arriendo/departamento/metropolitana/' + slug)).text();
      const m = h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/); props = m ? JSON.parse(m[1]).props.pageProps.propiedades.results : [];
      if (!m) avisos.push('TOCTOC ' + comunas[slug] + ': no se pudo leer la página'); } catch (e) { avisos.push('TOCTOC ' + comunas[slug] + ': ' + e.message); }
    for (const o of props) { const url = 'https://www.toctoc.com' + String(o.urlFicha || '').replace(/^https?:\/\/[^/]+/, '');
      const id = 'TT-' + url.split('/').pop().slice(2, 12); vistos.push(id);
      if (o.currencyType !== 1) continue;
      const precio = Number(String(((o.precios || []).find(p => p.prefix === '$') || {}).value || '0').replace(/\./g, ''));
      const lat = Number(o.latitud), lng = Number(o.longitud);
      if (!precio || precio < CFG.minimo || precio > CFG.maximo || !enZona(lat, lng)) continue;
      if (ALZA.test(o.description || '') || EXCL.test(o.titulo || '')) continue;
      const d = (o.dormitorios || [])[0]; const m2 = Number((o.superficie || [])[0]) || '';
      out.push({ id, comuna: o.comuna || comunas[slug], titulo: o.titulo, tipo: d === '0' ? 'Estudio' : d ? d + 'D' : '',
        m2: m2 >= 12 && m2 <= 150 ? m2 : '', precio, lat, lng, fuente: 'TOCTOC', url }); } }
  return { filas: out.map(fila).filter(Boolean), vistos, avisos }; }
window.extraer = async (portal) => { const r = portal === 'pi' ? await pi() : await toctoc(); window.EXTRACCION = r;
  document.body.innerHTML = '<pre id="salida"></pre>';
  document.getElementById('salida').textContent = 'FILAS ' + r.filas.length + '\n' + r.filas.join('\n') + '\nVISTOS ' + r.vistos.join(',') + '\nAVISOS ' + r.avisos.join('; ');
  return 'filas ' + r.filas.length + ', vistos ' + r.vistos.length + ', avisos ' + r.avisos.length; };
})();
