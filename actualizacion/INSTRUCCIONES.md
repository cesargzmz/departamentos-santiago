# Actualización diaria de departamentos

Procedimiento que sigue la tarea programada cada día. Agrega a la hoja los anuncios nuevos de Portal Inmobiliario y TOCTOC que cumplen los filtros de César.

- Hoja: "Búsqueda de departamento · Santiago", ID `17Yw66ojGsQQd-IbGJNdt64TrIHGT81NJ_UEEryblwfk`, pestaña `Departamentos` (sheetId `561241078`). Configuración regional es_CL: en fórmulas el separador es `;`.
- Página: https://cesargzmz.github.io/departamentos-santiago/ (lee la hoja; no hay que tocarla).
- Extractor: `actualizacion/extraer.js` de este repositorio. Se ejecuta dentro de una pestaña del portal con Claude in Chrome.

## Filtros que aplica el extractor

Arriendo entre $200.000 y $550.000 en pesos (sin UF), departamentos amoblados, de 1 dormitorio o estudio, en Ñuñoa y Providencia a 45 minutos o menos, más los de Macul y San Joaquín a 15 minutos o menos en edificios de hasta 8 años con gimnasio, sin estacionamiento de la Facultad de Educación UC (Campus San Joaquín) con el modelo de caminata más Línea 5. Excluye proyectos con precio "Desde", títulos con promociones o descuentos, y anuncios cuya descripción indica que el precio sube (UF, reajustes, primeros meses, etc.). Compara contra la hoja por ID y por duplicado de otro portal (mismo precio ±1 % a menos de 80 m).

## Pasos

1. Cargar las herramientas de Claude in Chrome (tabs_context_mcp, tabs_create_mcp, navigate, javascript_tool, get_page_text, tabs_close_mcp) y abrir una pestaña nueva.
2. **Portal Inmobiliario.** Navegar a `https://www.portalinmobiliario.com/` y ejecutar con javascript_tool:
   ```js
   const code = await (await fetch('https://raw.githubusercontent.com/cesargzmz/departamentos-santiago/main/actualizacion/extraer.js')).text();
   (0, eval)(code); window.RES = '...';
   extraer('pi').then(r => window.RES = r).catch(e => window.RES = 'err ' + e.message);
   await new Promise(r => setTimeout(r, 40000)); String(window.RES) + ' | ' + window.PROGRESO
   ```
   Si `RES` sigue en `...`, volver a consultar `String(window.RES)` cada 40 segundos (puede tardar 2 o 3 minutos porque revisa la descripción de cada anuncio nuevo). Si devuelve `err no se pudo leer la hoja`, esperar un minuto y repetir este paso una vez.
3. Leer el resultado con get_page_text. La línea `FILAS_HOJA` es un JSON con las filas nuevas en el orden de las columnas A a X de la hoja. Si la salida es muy larga se guarda en un archivo: leerla con Python.
4. **Escribir en la hoja** (solo si hay filas nuevas):
   - Leer `Departamentos!A:A` para saber la última fila con datos (`n`). Las nuevas van de `n+1` a `n+k`.
   - Escribir `FILAS_HOJA` tal cual con update_values en `Departamentos!A{n+1}:X{n+k}` (los números van como números; las fechas llevan apóstrofo para quedar como texto).
   - Con update_spreadsheet, copiar desde la fila `n` (la última existente) a las filas nuevas: `copyPaste` PASTE_NORMAL de las columnas J:K (índices 9 a 11) y Y:AC (índices 24 a 29), y `copyPaste` PASTE_FORMAT de A:AC (índices 0 a 29). Así las fórmulas de total, calidad de vida y vista se ajustan solas a cada fila.
   - Verificar con get_values que la columna K de las filas nuevas muestre la calidad de vida (por ejemplo "Alto").
4b. **Seguir publicados.** La línea `VISTOS` lista los ID de la hoja que siguen publicados. Con `Departamentos!A:A` ubicar sus filas y escribir la fecha de hoy (`'AAAA-MM-DD`) en la columna X de cada una con update_values. La página oculta por defecto los anuncios que no se han visto en más de 10 días, así que este paso mantiene visibles los vigentes.
5. **TOCTOC.** Navegar a `https://www.toctoc.com/` y repetir los pasos 2 a 4 con `extraer('toctoc')`. Hacerlo después de escribir lo de Portal Inmobiliario, para que el extractor detecte duplicados entre ambos portales.
6. **Yapo.** No se actualiza automáticamente: pide una verificación de Cloudflare que no se debe resolver por el usuario. Solo anotarlo en el resumen.
7. **Registro.** Agregar una fila en la pestaña `Fuentes` con append_values por cada portal: `["Departamentos", portal, dominio, "Chrome (actualizacion/extraer.js)", "Arriendo de departamentos en Ñuñoa y Providencia", "$200.000 a $550.000 en pesos; sin precios promocionales ni que suben", "'AAAA-MM-DD", nuevas, "Actualización diaria", "N anuncios revisados; D descartados; V de la hoja siguen publicados"]`.
8. Cerrar las pestañas abiertas.
9. Enviar a César un resumen breve en español: cuántos departamentos nuevos hubo por portal y comuna, y los 3 a 5 más interesantes de Ñuñoa y Providencia cerca del metro (precio, minutos a la Facultad, enlace). Si no hubo nuevos, decirlo en una línea. Si algo falló, decir qué y en qué paso.

## Reglas

- No cambiar el estado ni las notas de filas existentes; solo agregar filas nuevas y actualizar la columna X (Visto por última vez).
- No borrar filas ni pestañas.
- No resolver verificaciones de seguridad (CAPTCHA, Cloudflare) ni iniciar sesión en ningún portal.
- Si Chrome no está disponible, terminar e informar que la computadora o Chrome no estaban abiertos.
