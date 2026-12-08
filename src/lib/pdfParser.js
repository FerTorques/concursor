import * as pdfjsLib from 'pdfjs-dist';
import { aplicarReglasNormativas } from './normativeRules.js';
import { buildCargoObject, normalizeCat } from './cargoNormalizer.js';

// Configurar Worker de PDF.js de forma resiliente en navegador
if (typeof window !== 'undefined') {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version || '4.0.379'}/pdf.worker.min.mjs`;
  } catch (err) {
    console.warn('PDF.js worker fallback notice:', err);
  }
}

const HEADER_MATCHERS = [
  { key: 'orden', regex: /^(n[°º]|nro\.?|orden)$/i },
  { key: 'bp', regex: /^b\.?p\.?(\s*n[°º])?$/i },
  { key: 'nombre', regex: /^(nombre|establecimiento|biblioteca)$/i },
  { key: 'mod', regex: /^mod\.?$/i },
  { key: 'cat', regex: /^cat\.?$/i },
  { key: 'zona', regex: /^zona$/i },
  { key: 'jornada', regex: /^jornada$/i },
  { key: 'localidad', regex: /^localidad/i },
  { key: 'origen', regex: /^origen(\s|$|:)/i }
];

function matchHeaderKey(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  for (const m of HEADER_MATCHERS) {
    if (m.regex.test(clean)) return m.key;
  }
  return null;
}

/**
 * Agrupa ítems de texto de PDF.js en líneas horizontales (tolerancia 3pt).
 */
function groupItemsByLine(items) {
  const lineMap = new Map();
  for (const it of items) {
    const ry = Math.round(it.y / 3) * 3;
    if (!lineMap.has(ry)) lineMap.set(ry, []);
    lineMap.get(ry).push(it);
  }
  return lineMap;
}

/**
 * Detecta la fila de encabezados de tabla y construye el esquema de columnas.
 * Si no encuentra fila de encabezados, devuelve null.
 */
function detectHeaderColumns(lineMap) {
  const sortedYs = Array.from(lineMap.keys()).sort((a, b) => b - a);

  for (const ry of sortedYs) {
    const items = [...lineMap.get(ry)].sort((a, b) => a.x - b.x);
    const matched = [];
    const seenKeys = new Set();

    for (const it of items) {
      const key = matchHeaderKey(it.text);
      if (key && !seenKeys.has(key)) {
        seenKeys.add(key);
        matched.push({
          key,
          x: it.x,
          width: it.width || it.text.length * 5,
          centerX: it.x + (it.width || it.text.length * 5) / 2
        });
      }
    }

    if (matched.length >= 4 && seenKeys.has('orden')) {
      return {
        headerY: ry,
        columns: matched.sort((a, b) => a.x - b.x)
      };
    }
  }
  return null;
}

/**
 * Refina los límites horizontales [minX, maxX] de cada columna detectando los
 * canales verticales vacíos (gutters) entre columnas de datos reales.
 * Si no encuentra un canal claro entre dos columnas, usa el punto medio de sus encabezados.
 */
function computeColumnBounds(columns, sampleItems, headerY) {
  const n = columns.length;
  const bounds = columns.map((col, idx) => ({
    key: col.key,
    headerX: col.x,
    centerX: col.centerX,
    minX: idx === 0 ? -Infinity : (columns[idx - 1].centerX + col.centerX) / 2,
    maxX: idx === n - 1 ? Infinity : (col.centerX + columns[idx + 1].centerX) / 2
  }));

  const dataOnly = sampleItems.filter((it) => {
    if (headerY !== null && it.y >= headerY - 2) return false;
    if (REGION_REGEX.test(it.text) || CATEGORIA_SUBHEADER_REGEX.test(it.text) || BOILERPLATE_REGEX.test(it.text)) {
      return false;
    }
    return true;
  });

  if (dataOnly.length === 0) return bounds;

  // Mapa de ocupación horizontal a resolución de 1pt
  const maxPageX = Math.ceil(Math.max(...dataOnly.map((it) => it.x + (it.width || it.text.length * 4.5)), 900));
  const occupied = new Uint8Array(maxPageX + 2);

  for (const it of dataOnly) {
    const start = Math.max(0, Math.floor(it.x));
    const end = Math.min(maxPageX, Math.ceil(it.x + Math.max(2, it.width || it.text.length * 4.5) - 1));
    for (let x = start; x <= end; x++) {
      occupied[x] = 1;
    }
  }

  // Extraer intervalos vacíos (gutters) de al menos 3pt de ancho
  const gutters = [];
  let gStart = null;
  for (let x = 0; x <= maxPageX; x++) {
    if (occupied[x] === 0) {
      if (gStart === null) gStart = x;
    } else if (gStart !== null) {
      if (x - gStart >= 3) {
        gutters.push({ start: gStart, end: x - 1, mid: (gStart + x - 1) / 2, width: x - gStart });
      }
      gStart = null;
    }
  }

  // Para cada límite entre columna i e i+1, avanzar secuencialmente de izquierda a derecha
  // asegurando que el gutter esté DESPUÉS del inicio real de datos de la columna i
  let prevSplitX = 0;
  for (let i = 0; i < n - 1; i++) {
    // Primer píxel ocupado desde prevSplitX (inicio real de datos de la columna i)
    let colDataStart = Math.floor(Math.max(prevSplitX, columns[i].x - 10));
    while (colDataStart < maxPageX && occupied[colDataStart] === 0) {
      colDataStart++;
    }

    const leftBound = colDataStart + 4;
    const rightBound = columns[i + 1].centerX + 15;
    const candidates = gutters.filter((g) => g.mid > leftBound && g.mid < rightBound);
    if (candidates.length > 0) {
      // Elegir el gutter más cercano al punto medio esperado o el más ancho si hay varios
      const expectedMid = (colDataStart + columns[i + 1].centerX) / 2;
      const best = candidates.reduce((a, b) =>
        Math.abs(b.mid - expectedMid) < Math.abs(a.mid - expectedMid) ? b : a
      );
      bounds[i].maxX = best.mid;
      bounds[i + 1].minX = best.mid;
      prevSplitX = best.mid;
    } else {
      prevSplitX = bounds[i].maxX;
    }
  }

  return bounds;
}

const REGION_REGEX = /^REGI[OÓ]N\s+/i;
const CATEGORIA_SUBHEADER_REGEX = /^[123][ªºa]\s+CATEGOR[IÍ]A$/i;
const BOILERPLATE_REGEX = /^(PLANILLA\s+ANEXA|CARGOS\s+VACANTES|PARA\s+CUBRIR\s+CARGOS|DE\s+BIBLIOTECAS|P[ÁA]GINA\s+\d+)/i;

/**
 * Parsea un PDF de Planilla Anexa I de forma dinámica (soporta orientación
 * vertical/apaisada y cualquier orden de columnas definido en el encabezado).
 */
export async function parsearPdfPlanilla(fileOrBuffer, options = {}) {
  const { aplicarReglas = false } = options;

  let arrayBuffer;
  if (fileOrBuffer instanceof ArrayBuffer) {
    arrayBuffer = fileOrBuffer;
  } else if (fileOrBuffer instanceof Blob || fileOrBuffer instanceof File) {
    arrayBuffer = await fileOrBuffer.arrayBuffer();
  } else {
    throw new Error('Tipo de archivo no soportado para parsear PDF');
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    useSystemFonts: true
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;

  let schemaBounds = null;
  let currentRegion = 'REGION I - Misión Nueva Pompeya';
  let currentCatSubheader = '';
  let totalTextItems = 0;
  const rawRows = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();

    const allItems = [];
    for (const item of textContent.items) {
      if (!item.str || !item.str.trim()) continue;
      allItems.push({
        text: item.str.trim(),
        x: item.transform[4],
        y: item.transform[5],
        width: item.width || 0
      });
    }
    totalTextItems += allItems.length;

    const lineMap = groupItemsByLine(allItems);
    const detected = detectHeaderColumns(lineMap);
    let headerY = null;

    if (detected) {
      headerY = detected.headerY;
      schemaBounds = computeColumnBounds(detected.columns, allItems, headerY);
    }

    if (!schemaBounds) {
      continue;
    }

    const ordenBound = schemaBounds.find((b) => b.key === 'orden') || schemaBounds[0];
    const anchors = [];
    const regions = [];
    const subheaderYs = new Set();

    const sortedYs = Array.from(lineMap.keys()).sort((a, b) => b - a);
    for (const ry of sortedYs) {
      if (headerY !== null && ry >= headerY - 2) continue;

      const items = [...lineMap.get(ry)].sort((a, b) => a.x - b.x);
      const lineText = items.map((i) => i.text).join(' ').replace(/\s+/g, ' ').trim();

      if (BOILERPLATE_REGEX.test(lineText)) {
        subheaderYs.add(ry);
        continue;
      }

      if (REGION_REGEX.test(lineText) && !/^\d{1,4}$/.test(items[0].text)) {
        regions.push({ y: items[0].y, ry, text: lineText });
        continue;
      }

      if (CATEGORIA_SUBHEADER_REGEX.test(lineText)) {
        subheaderYs.add(ry);
        regions.push({ y: items[0].y, ry, text: null, catSub: normalizeCat(lineText[0]) });
        continue;
      }

      const first = items[0];
      if (
        first &&
        first.x >= ordenBound.minX &&
        first.x < ordenBound.maxX &&
        /^\d{1,4}$/.test(first.text)
      ) {
        anchors.push({
          orden: parseInt(first.text, 10),
          y: first.y
        });
      }
    }

    anchors.sort((a, b) => b.y - a.y);
    regions.sort((a, b) => b.y - a.y);

    const dataItems = allItems.filter((it) => {
      if (headerY !== null && it.y >= headerY - 2) return false;
      const ry = Math.round(it.y / 3) * 3;
      if (subheaderYs.has(ry)) return false;
      if (regions.some((r) => Math.abs(it.y - r.y) < 3)) return false;
      if (/^Página\s+\d+/i.test(it.text)) return false;
      return true;
    });

    for (let i = 0; i < anchors.length; i++) {
      const anchor = anchors[i];

      let reg = currentRegion;
      let catSub = currentCatSubheader;
      for (const r of regions) {
        if (r.y > anchor.y) {
          if (r.text) reg = r.text;
          if (r.catSub) catSub = r.catSub;
        }
      }

      let effectiveUpper = i === 0 ? Infinity : (anchors[i - 1].y + anchor.y) / 2;
      for (const r of regions) {
        if (r.y > anchor.y && r.y < effectiveUpper) {
          effectiveUpper = r.y;
        }
      }

      let effectiveLower = i === anchors.length - 1 ? -Infinity : (anchor.y + anchors[i + 1].y) / 2;
      for (const r of regions) {
        if (r.y < anchor.y && r.y > effectiveLower) {
          effectiveLower = r.y;
        }
      }

      const rowItems = dataItems
        .filter((it) => it.y <= effectiveUpper && it.y > effectiveLower)
        .sort((a, b) => (Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x));

      const cols = {
        nombre: [],
        bp: [],
        mod: [],
        cat: [],
        zona: [],
        jornada: [],
        localidad: [],
        origen: []
      };

      for (const it of rowItems) {
        const target = schemaBounds.find((b) => it.x >= b.minX && it.x < b.maxX);
        if (!target || target.key === 'orden') continue;
        if (cols[target.key]) {
          cols[target.key].push(it.text);
        }
      }

      const clean = (arr) => arr.join(' ').replace(/\s+/g, ' ').trim();

      rawRows.push(
        buildCargoObject(
          {
            orden: anchor.orden,
            region: reg,
            nombre: clean(cols.nombre),
            bp: clean(cols.bp),
            cat: clean(cols.cat) || catSub || '1ª',
            mod: clean(cols.mod),
            zona: clean(cols.zona),
            jornada: clean(cols.jornada),
            localidad: clean(cols.localidad),
            origen: clean(cols.origen)
          },
          anchor.orden,
          'cargo-pdf'
        )
      );
    }

    for (const r of regions) {
      if (r.text) currentRegion = r.text;
      if (r.catSub) currentCatSubheader = r.catSub;
    }
  }

  if (totalTextItems < 10) {
    throw new Error(
      'El PDF no contiene texto seleccionable (posiblemente es un documento escaneado como imagen). Usá la importación por CSV como alternativa.'
    );
  }

  if (rawRows.length === 0) {
    throw new Error(
      'No se pudieron detectar filas de vacantes en el PDF. Verificá que la planilla tenga encabezados (ORDEN/N°, NOMBRE, B.P., etc.) o usá la carga por CSV.'
    );
  }

  const colsList = schemaBounds ? schemaBounds.map((b) => b.key) : [];

  if (aplicarReglas) {
    const resultado = aplicarReglasNormativas(rawRows);
    return {
      rawRows,
      cargos: resultado.cargos,
      reporte: {
        ...resultado.reporte,
        logs: [
          `Columnas detectadas en PDF: ${colsList.join(', ')}`,
          ...resultado.reporte.logs
        ]
      },
      numPages,
      columnasDetectadas: colsList
    };
  }

  return {
    rawRows,
    cargos: rawRows,
    reporte: {
      exclusiones: 0,
      inclusiones: 0,
      rectificaciones: 0,
      logs: [
        `Columnas detectadas en PDF: ${colsList.join(', ')}`,
        `Lectura directa del PDF completada: ${rawRows.length} cargos extraídos en ${numPages} páginas (sin reglas normativas adicionales).`
      ]
    },
    numPages,
    columnasDetectadas: colsList
  };
}
