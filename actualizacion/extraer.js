/* Extractor de anuncios para la actualización diaria.
   Se ejecuta en Chrome con javascript_tool:
   - en una pestaña de https://www.portalinmobiliario.com  -> await extraer('pi')
   - en una pestaña de https://www.toctoc.com               -> await extraer('toctoc')
   Deja el resultado en window.EXTRACCION y lo muestra en un <pre> para leerlo con get_page_text.
   Compara con la hoja (vía la API de Apps Script) y deja solo los anuncios nuevos.
   Formato de cada fila nueva (separada por |):
   ID|comuna|sector|titulo|tipo|m2|arriendo|minutos|como|bici|lat|lng|fuente|url            */
(() => {
const CFG = { maximo: 550000, minimo: 200000, fac: [-33.4981301, -70.6145412], pie: 4.8, factor: 1.25,
  bici: 15, maxMin: 45, cercaMin: 15, maxAnios: 8 };
/* Estaciones: [lat, lng, minutos fijos (espera, viaje, transbordos y salida hasta la Facultad), líneas] */
const EST = { 'Camino Agrícola': [-33.4918, -70.6175, 10, '5'], 'Carlos Valdovinos': [-33.4864, -70.6192, 12, '5'],
  'Rodrigo de Araya': [-33.477516, -70.622314, 14, '5'], 'Ñuble': [-33.46719, -70.62519, 16, '5'],
  'Irarrázaval': [-33.453135, -70.628929, 18, '5'], 'Santa Isabel': [-33.44695, -70.63045, 20, '5'],
  'Estadio Nacional': [-33.46228, -70.60611, 24, '6 y 5'], 'Ñuñoa': [-33.45447, -70.60544, 26, '6 y 5'],
  'Inés de Suárez': [-33.43888, -70.6072, 28, '6 y 5'], 'Monseñor Eyzaguirre': [-33.45316, -70.61383, 26, '3 y 5'],
  'Chile España': [-33.45495, -70.59748, 30, '3 y 5'], 'Villa Frei': [-33.45462, -70.58099, 34, '3 y 5'],
  'Pedrero': [-33.508, -70.6124, 10, '5'], 'San Joaquín': [-33.4992462, -70.6158507, 0, '5'] };
const ALZA = /primer(o)?s?\s+\d+\s+mes|primeros\s+(dos|tres|cuatro|seis|\d+)\s+mes|\d\s*primeros\s*meses|despu[eé]s\s+del?\s+\w+\s+mes|reajuste\s+mensual|\bUF\b|semestral|precio\s+promocional|valor\s+promocional|tercer mes|3er\.? mes|segundo mes|desde el \w+ mes|trimestral|cada 6 meses/i;
const EXCL = /\[PROMO\]|promo|descuento|dscto|dcto|\d+\s*%|% off|mitad de precio|gratis|primer(os)? mes|precio especial|pieza|habitaci[oó]n|busco|oficina|local comercial|(?<!sin\s)estac(ionamie\w*|\.|\s|$)|\$\s?5[6-9]\d\.\d{3}|\$\s?[6-9]\d{2}\.\d{3}/i;
const km = (a, b) => { const R = 6371, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const trayecto = (lat, lng) => { const p = [lat, lng], c = CFG; let m = { min: km(p, c.fac) * c.factor / c.pie * 60, como: 'Caminando' };
  for (const n in EST) { const s = EST[n]; if (!s[2]) continue; const pie = km(p, s) * c.factor / c.pie * 60; const t = pie + s[2];
    if (t < m.min - 1) m = { min: t, como: Math.round(pie) + ' min a pie a Metro ' + n + ', Línea' + (s[3].length > 1 ? 's ' : ' ') + s[3] }; }
  const cer = Object.keys(EST).sort((a, b) => km(p, EST[a]) - km(p, EST[b]))[0];
  return { min: Math.round(m.min), como: m.como, bici: Math.round(km(p, c.fac) * c.factor / c.bici * 60), sector: 'Metro ' + cer }; };
const enZona = (lat, lng) => lat < -33.41 && lat > -33.515 && lng > -70.64 && lng < -70.565;
const limpio = s => String(s || '').replace(/[|\n\r]+/g, ' ').trim().slice(0, 60);
const CERCA = ['Macul', 'San Joaquín']; /* en estas comunas solo se aceptan los que quedan junto a la Facultad */
const fila = o => { const t = trayecto(o.lat, o.lng); if (t.min > (CERCA.includes(o.comuna) ? CFG.cercaMin : CFG.maxMin) || /^[2-9]D/.test(o.tipo || '')) return null;
  return [o.id, o.comuna, t.sector, limpio(o.titulo), o.tipo || '', o.m2 || '', o.precio, t.min, t.como, t.bici, o.lat.toFixed(6), o.lng.toFixed(6), o.fuente, o.url].join('|'); };
function arr(h, k) { const s = h.indexOf(k); if (s < 0) return null; const i = h.indexOf('[', s); let d = 0, q = false, e = false;
  for (let j = i; j < h.length; j++) { const c = h[j]; if (q) { if (e) e = false; else if (c === '\\') e = true; else if (c === '"') q = false; continue; }
    if (c === '"') q = true; else if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') { d--; if (d === 0) return JSON.parse(h.slice(i, j + 1)); } } return null; }
function resultadosPI(h) { let pos = -1; while ((pos = h.indexOf('"results":[', pos + 1)) >= 0) { const R = arr(h.slice(pos), '"results":[');
    if (R && R.some(r => r && (r.polycard || r.items))) return R.flatMap(r => r.items ? r.items : [r]).filter(r => r.polycard); } return []; }
async function pi() { const out = [], avisos = [], vistos = new Set();
  const comunas = { 'nunoa-metropolitana': 'Ñuñoa', 'providencia-metropolitana': 'Providencia', 'macul-metropolitana': 'Macul', 'san-joaquin-metropolitana': 'San Joaquín' };
  for (const slug in comunas) { for (let desde = 1; desde <= 1000; desde += 100) {
      const u = '/arriendo/departamento/' + slug + '/_PriceRange_' + CFG.minimo + 'CLP-' + CFG.maximo + 'CLP' + (desde > 1 ? '_Desde_' + desde : '') + '_FURNISHED_242085_DisplayType_M';
      window.PROGRESO = 'PI ' + comunas[slug] + ' desde ' + desde; let R = []; try { R = resultadosPI(await (await fetch(u, { signal: AbortSignal.timeout(60000) })).text()); } catch (e) { avisos.push('PI ' + comunas[slug] + ': ' + e.message); break; }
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
        const tipo = (/estudio|monoambiente/i.test(at + ' ' + titulo) ? 'Estudio' : dm ? dm[1] + 'D' : '') + ' · amoblado';
        const url = 'https://www.portalinmobiliario.com/' + String(md.url || '').replace(/^(https?:\/\/)?[^/]*\//, '').split('#')[0].split('?')[0];
        if (comp.price.prefix && /desde/i.test(comp.price.prefix.text || '')) continue; // proyectos con rango de precios
        const m2 = mm ? Number(mm[1]) : 0;
        out.push({ id, comuna: comunas[slug], titulo, tipo, m2: m2 >= 12 && m2 <= 150 ? m2 : '', precio, lat, lng, fuente: 'Portal Inmobiliario', url }); }
      if (R.length < 90) break; } }
  return { filas: out.map(fila).filter(Boolean), vistos: [...vistos], avisos }; }
async function toctoc() { const out = [], avisos = [], vistos = [];
  const comunas = { 'nunoa': 'Ñuñoa', 'providencia': 'Providencia' };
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
      if (!/amoblad|amueblad/i.test((o.titulo || '') + ' ' + (o.description || '')) || /sin amoblar|no amoblad/i.test((o.titulo || '') + ' ' + (o.description || ''))) continue;
      const d = (o.dormitorios || [])[0]; const m2 = Number((o.superficie || [])[0]) || '';
      out.push({ id, comuna: o.comuna || comunas[slug], titulo: o.titulo, tipo: (d === '0' ? 'Estudio' : d ? d + 'D' : '') + ' · amoblado',
        m2: m2 >= 12 && m2 <= 150 ? m2 : '', precio, lat, lng, fuente: 'TOCTOC', url }); } }
  return { filas: out.map(fila).filter(Boolean), vistos, avisos }; }
const API = 'https://script.google.com/macros/s/AKfycbw5zRP6rYYkxe97TigxqS8hnsr9HHSaWmn5EFyOVXcy9TK1PIalIqv5pVJxhEFkys3y/exec?accion=listar';
/* La API de Apps Script responde mal desde las páginas de los portales, así que la hoja se lee a través
   de un marco en github.io (actualizacion/puente.html) que la entrega con postMessage. */
const PUENTE = 'https://cesargzmz.github.io/departamentos-santiago/actualizacion/puente.html';
const leerHoja1 = () => new Promise((ok, mal) => { const f = document.createElement('iframe'); f.style.display = 'none'; f.src = PUENTE + '?' + Date.now();
  const fin = setTimeout(() => mal(new Error('la hoja no respondió en 90 segundos')), 90000);
  window.addEventListener('message', function m(e) { if (e.origin !== 'https://cesargzmz.github.io') return;
    if (e.data === 'puente-listo') { f.contentWindow.postMessage('leer-hoja', 'https://cesargzmz.github.io'); return; }
    clearTimeout(fin); window.removeEventListener('message', m); f.remove();
    if (e.data && e.data.ok) ok({ departamentos: e.data.H.map(h => ({ id: h[0], arriendo: h[1], lat: h[2], lng: h[3] })) }); else mal(new Error('no se pudo leer la hoja: ' + (e.data && e.data.error))); });
  document.documentElement.appendChild(f); });
const aNum = x => typeof x === 'number' ? x : Number(String(x).replace(/[^\d,-]/g, '').replace(',', '.'));
const leerHoja = async () => { let ult; for (let k = 1; k <= 3; k++) { try { return await leerHoja1(); } catch (e) { ult = e; window.PROGRESO_HOJA = 'intento ' + k + ' falló: ' + e.message; await new Promise(r => setTimeout(r, 15000)); } } throw ult; };
/* extraer(portal, datosHoja): datosHoja es opcional. Si se entrega, debe ser una lista de [id, arriendo, lat, lng]
   leída de la hoja con el conector de Google Sheets, y se usa en vez del puente. */
window.extraer = async (portal, datosHoja) => {
  window.PROGRESO = 'inicio'; const hp = (datosHoja ? Promise.resolve({ departamentos: datosHoja.map(h => ({ id: String(h[0]), arriendo: aNum(h[1]), lat: aNum(h[2]), lng: aNum(h[3]) })) }) : leerHoja()).then(h => { window.PROGRESO_HOJA = 'hoja leída'; return h; });
  const r = await (portal === 'pi' ? pi() : toctoc()); window.PROGRESO = 'portal listo, esperando la hoja'; const hoja = await hp;
  const H = hoja.departamentos || [];
  const conocidos = new Set(H.map(d => d.id));
  const nuevas = [], dups = [], vistos = r.vistos.filter(id => conocidos.has(id));
  for (const f of r.filas) { const c = f.split('|'); const id = c[0];
    if (conocidos.has(id)) continue;
    const precio = Number(c[6]), ll = [Number(c[10]), Number(c[11])];
    const d = H.find(h => Math.abs(h.arriendo - precio) <= Math.max(5000, precio * 0.01) && km([h.lat, h.lng], ll) < 0.08);
    if (d) { dups.push(id + '>' + d.id); vistos.push(d.id); continue; }
    nuevas.push(f); }
  // Revisa la descripción de cada anuncio nuevo de Portal Inmobiliario: descarta precios que suben o promocionales
  const descartadas = [], notas = {};
  if (portal === 'pi') { const quedan = [];
    for (const f of nuevas) { const c = f.split('|'); window.PROGRESO = 'revisando descripción ' + c[0];
      try { const h = await (await fetch(c[13], { signal: AbortSignal.timeout(45000) })).text();
        const doc = new DOMParser().parseFromString(h, 'text/html');
        const desc = (doc.querySelector('.ui-pdp-description__content') || {}).textContent || '';
        if (ALZA.test(desc) || EXCL.test(desc.slice(0, 300))) { descartadas.push(c[0] + ' (precio que cambia o promoción)'); continue; }
        const at = k => { const m = h.match(new RegExp('"id":"' + k + '","text":"([^"]*)"')); return m ? m[1] : ''; };
        if (Number(at('Estacionamientos')) > 0) { descartadas.push(c[0] + ' (incluye estacionamiento)'); continue; }
        if (CERCA.includes(c[1])) { const an = parseInt(at('Antigüedad'), 10), gym = at('Gimnasio') === 'Sí' || /gimnasio|\bgym/i.test(desc);
          if (!(an >= 0 && an <= CFG.maxAnios) || !gym) { descartadas.push(c[0] + ' (junto a la Facultad pero sin edificio nuevo con gimnasio)'); continue; }
          notas[c[0]] = 'Cerca de la Facultad · edificio de ' + an + (an === 1 ? ' año' : ' años') + ' · gimnasio · sin estacionamiento'; }
        if (/listado\.mercadolibre|no est[aá] disponible|publicaci[oó]n pausada/i.test(h.slice(0, 20000)) && !desc) { descartadas.push(c[0] + ' (ya no está publicado)'); continue; }
      } catch (e) { /* si no se pudo revisar, se conserva */ }
      quedan.push(f); }
    nuevas.length = 0; nuevas.push(...quedan); }
  // Filas listas para la hoja, columnas A a X. J (total) y K (ICVU) quedan vacías: se completan con fórmulas aparte.
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
  const filasHoja = nuevas.map(f => { const c = f.split('|'); const url = c[13]; const pi = c[12] === 'Portal Inmobiliario';
    return [c[0], 'Nuevo', c[1], c[2], c[3], c[4], c[5] === '' ? '' : Number(c[5]), Number(c[6]), '', '', '', Number(c[7]), c[8], Number(c[9]),
      Number(c[10]), Number(c[11]), c[12], pi ? '=HYPERLINK("' + url + '";"Ver")' : '', '', pi ? '' : '=HYPERLINK("' + url + '";"Ver")', 1, notas[c[0]] || '', "'" + hoy, "'" + hoy]; });
  const res = { nuevas, filasHoja, hoy, dups, descartadas, vistos: [...new Set(vistos)], avisos: r.avisos, revisados: r.filas.length, enHoja: H.length };
  window.EXTRACCION = res;
  document.body.innerHTML = '<pre id="salida"></pre>';
  document.getElementById('salida').textContent = 'FECHA ' + hoy + '\nFILAS_HOJA ' + JSON.stringify(filasHoja) + '\nNUEVAS ' + nuevas.length + '\n' + nuevas.join('\n') + '\nDUPLICADOS ' + dups.length + '\n' + dups.join('\n') +
    '\nDESCARTADAS ' + descartadas.length + '\n' + descartadas.join('\n') + '\nVISTOS ' + res.vistos.length + '\n' + res.vistos.join(',') + '\nAVISOS ' + (r.avisos.join('; ') || 'ninguno');
  return 'revisados ' + r.filas.length + ', nuevas ' + nuevas.length + ', duplicados ' + dups.length + ', vistos ' + res.vistos.length + ', descartadas ' + descartadas.length + ', avisos ' + r.avisos.length; };
})();
