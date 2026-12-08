import { buildCargoObject } from './cargoNormalizer.js';

/**
 * Detecta el delimitador más probable (';', ',', '\t') fuera de comillas.
 */
export function detectCsvDelimiter(text) {
  const sampleLines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  const candidates = [';', ',', '\t'];
  let best = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => {
      let inQuotes = false;
      let count = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (!inQuotes && ch === delim) count++;
      }
      return count;
    });
    const minCount = Math.min(...counts);
    const totalCount = counts.reduce((a, b) => a + b, 0);
    // Preferimos delimitadores consistentes en todas las filas de muestra
    const score = minCount > 0 ? totalCount * 2 : totalCount;
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }
  return best;
}

/**
 * Parsea texto CSV/TSV respetando comillas RFC-4180 y saltos de línea internos.
 */
export function parseCsvText(rawText, options = {}) {
  const cleanText = String(rawText || '').replace(/^\uFEFF/, '');
  if (!cleanText.trim()) {
    return { headers: [], rows: [], delimiter: ';' };
  }

  const delimiter = options.delimiter || detectCsvDelimiter(cleanText);
  const hasHeader = options.hasHeader !== false;

  const parsedRows = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((c) => c !== '')) parsedRows.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        if (currentRow.some((c) => c !== '')) parsedRows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((c) => c !== '')) parsedRows.push(currentRow);
  }

  if (parsedRows.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  const maxCols = Math.max(...parsedRows.map((r) => r.length));
  const normalizeLen = (r) => {
    const copy = [...r];
    while (copy.length < maxCols) copy.push('');
    return copy;
  };

  if (hasHeader) {
    const headers = normalizeLen(parsedRows[0]).map((h, idx) => h || `Columna ${idx + 1}`);
    const rows = parsedRows.slice(1).map(normalizeLen);
    return { headers, rows, delimiter };
  }

  const headers = Array.from({ length: maxCols }, (_, idx) => `Columna ${idx + 1}`);
  const rows = parsedRows.map(normalizeLen);
  return { headers, rows, delimiter };
}

const HEADER_SYNONYMS = [
  { key: 'orden', regex: /^(n[°º]?|nro\.?|orden|ord\.?)$/i },
  { key: 'bp', regex: /^(b\.?\s*p\.?(\s*n[°º]?)?|biblioteca\s*n[°º]?)$/i },
  { key: 'nombre', regex: /(nombre|establecimiento|escuela|biblioteca|instituci[oó]n)/i },
  { key: 'region', regex: /(regi[oó]n|regional)/i },
  { key: 'mod', regex: /(^mod\.?$|modalidad)/i },
  { key: 'cat', regex: /(^cat\.?$|categor[ií]a)/i },
  { key: 'jornada', regex: /(jornada|turno)/i },
  { key: 'zona', regex: /(^zona$|grupo\s*zona)/i },
  { key: 'localidad', regex: /(localidad|ciudad|departamento)/i },
  { key: 'origen', regex: /(origen|motivo|resoluci[oó]n|causa)/i },
  { key: 'estado', regex: /(^estado$|situaci[oó]n)/i }
];

/**
 * Sugiere un mapeo { [colIndex]: fieldKey } a partir de los nombres de columna.
 */
export function autoMapCsvColumns(headers) {
  const mapping = {};
  const usedFields = new Set();

  headers.forEach((header, idx) => {
    const clean = String(header || '').trim();
    let matched = '';
    for (const rule of HEADER_SYNONYMS) {
      if (!usedFields.has(rule.key) && rule.regex.test(clean)) {
        matched = rule.key;
        usedFields.add(rule.key);
        break;
      }
    }
    mapping[idx] = matched;
  });

  return mapping;
}

/**
 * Aplica el mapeo de columnas elegido por el usuario y genera objetos Cargo listos.
 */
export function applyCsvMapping(rows, mapping, { inheritRegion = true } = {}) {
  const cargos = [];
  let lastRegion = 'REGION I - Misión Nueva Pompeya';

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const raw = {};

    for (const [colIdxStr, fieldKey] of Object.entries(mapping)) {
      if (!fieldKey) continue;
      const val = row[Number(colIdxStr)] ?? '';
      if (raw[fieldKey]) {
        raw[fieldKey] = `${raw[fieldKey]} ${val}`.trim();
      } else {
        raw[fieldKey] = val;
      }
    }

    if (inheritRegion) {
      if (raw.region && raw.region.trim()) {
        lastRegion = raw.region.trim();
      } else {
        raw.region = lastRegion;
      }
    }

    // Saltar filas completamente vacías en nombre y bp
    if (!raw.nombre && !raw.bp) continue;

    cargos.push(buildCargoObject(raw, cargos.length + 1, 'cargo-csv'));
  }

  return cargos;
}
