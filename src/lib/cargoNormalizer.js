/**
 * Normalización compartida de campos de Cargos Vacantes
 * Utilizada tanto por el parser de PDF como por el importador CSV.
 */

export const CARGO_TARGET_FIELDS = [
  { key: 'orden', label: 'Orden (N°)', required: false },
  { key: 'region', label: 'Región Educativa', required: false },
  { key: 'bp', label: 'B.P. N°', required: false },
  { key: 'nombre', label: 'Nombre / Establecimiento', required: true },
  { key: 'mod', label: 'Modalidad', required: false },
  { key: 'cat', label: 'Categoría', required: false },
  { key: 'jornada', label: 'Jornada', required: false },
  { key: 'zona', label: 'Zona', required: false },
  { key: 'localidad', label: 'Localidad', required: false },
  { key: 'origen', label: 'Origen de la Vacante', required: false },
  { key: 'estado', label: 'Estado inicial', required: false }
];

export function normalizeCat(raw) {
  const s = String(raw || '').trim();
  if (!s) return '1ª';
  if (/^1[ª°a.]*$/i.test(s)) return '1ª';
  if (/^2[ª°a.]*$/i.test(s)) return '2ª';
  if (/^3[ª°a.]*$/i.test(s)) return '3ª';
  return s.replace(/(\d+)\s*[a°]\.?/gi, '$1ª');
}

export function normalizeJornada(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'Simple';
  return s.replace(/^Complet\s+a$/i, 'Completa');
}

export function normalizeEstado(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (['disponible', 'asignada', 'reservada', 'no_habilitada'].includes(s)) return s;
  if (s.includes('no habilit') || s.includes('desafect')) return 'no_habilitada';
  return 'disponible';
}

export function buildCargoObject(raw, fallbackOrden, idPrefix = 'cargo-imp') {
  const ordenNum = parseInt(String(raw.orden ?? '').replace(/\D/g, ''), 10);
  const orden = Number.isFinite(ordenNum) && ordenNum > 0 ? ordenNum : fallbackOrden;

  return {
    id: raw.id || `${idPrefix}-${orden}`,
    orden,
    region: String(raw.region || 'Sin Región').replace(/\s+/g, ' ').trim(),
    nombre: String(raw.nombre || '').replace(/\s+/g, ' ').trim(),
    bp: String(raw.bp || '').replace(/\s+/g, ' ').trim(),
    cat: normalizeCat(raw.cat),
    mod: String(raw.mod || 'Pública').replace(/\s+/g, ' ').trim() || 'Pública',
    zona: String(raw.zona || 'ZU 1').replace(/\s+/g, ' ').trim() || 'ZU 1',
    jornada: normalizeJornada(raw.jornada),
    localidad: String(raw.localidad || '').replace(/\s+/g, ' ').trim(),
    origen: String(raw.origen || 'CONCURSO GENERAL - MECCYT').replace(/\s+/g, ' ').trim() || 'CONCURSO GENERAL - MECCYT',
    estado: normalizeEstado(raw.estado),
    titular_nombre: '',
    titular_dni: '',
    reserva_nombre: '',
    reserva_dni: '',
    etiqueta_normativa: '',
    observaciones: ''
  };
}
