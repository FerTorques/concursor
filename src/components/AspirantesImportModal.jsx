import React, { useState, useEffect } from 'react';
import { useCargos } from '../context/CargosContext';
import { getEtapasForTipo } from '../lib/normativeRules';
import { Upload, FileText, X, CheckCircle2, AlertCircle, Trash2, Users } from 'lucide-react';

/**
 * Parsea un texto CSV o TXT con líneas de aspirantes.
 * Soporta separadores ';', ',' o tabulador, y encabezados opcionales.
 * Recupera: APELLIDO Y NOMBRES y DNI.
 */
function parseAspirantesText(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const validos = [];
  const errores = [];
  const dnisVistos = new Set();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Saltar posible fila de encabezado
    if (
      i === 0 &&
      /apellido|nombre|dni|documento/i.test(line) &&
      !/\d{6,}/.test(line)
    ) {
      continue;
    }

    let nombre = '';
    let dniRaw = '';

    if (line.includes(';')) {
      const parts = line.split(';').map((p) => p.trim());
      if (parts.length >= 2) {
        // Detectar cuál columna tiene el DNI (solo dígitos / puntos)
        if (/^[\d.\s]{6,12}$/.test(parts[0]) && !/^\d+$/.test(parts[1])) {
          dniRaw = parts[0];
          nombre = parts.slice(1).join(' ');
        } else {
          nombre = parts[0];
          dniRaw = parts[1];
        }
      }
    } else if (line.includes('\t')) {
      const parts = line.split('\t').map((p) => p.trim());
      if (parts.length >= 2) {
        nombre = parts[0];
        dniRaw = parts[1];
      }
    } else if (line.includes(',')) {
      // Cuidado: puede ser "GOMEZ, MARIA LAURA, 28450912" o "GOMEZ MARIA, 28450912"
      const lastCommaIdx = line.lastIndexOf(',');
      const rightPart = line.slice(lastCommaIdx + 1).trim();
      const leftPart = line.slice(0, lastCommaIdx).trim();
      if (/^[\d.\s]{6,12}$/.test(rightPart)) {
        nombre = leftPart;
        dniRaw = rightPart;
      } else {
        const firstCommaIdx = line.indexOf(',');
        const p0 = line.slice(0, firstCommaIdx).trim();
        const p1 = line.slice(firstCommaIdx + 1).trim();
        if (/^[\d.\s]{6,12}$/.test(p0)) {
          dniRaw = p0;
          nombre = p1;
        } else {
          nombre = p0;
          dniRaw = p1;
        }
      }
    }

    const dniClean = dniRaw.replace(/\D/g, '');
    const nombreClean = nombre.replace(/^["']|["']$/g, '').trim();

    if (!nombreClean || dniClean.length < 6) {
      errores.push({ linea: i + 1, raw: line, motivo: 'Formato inválido (falta nombre o DNI)' });
      continue;
    }

    if (dnisVistos.has(dniClean)) {
      errores.push({ linea: i + 1, raw: line, motivo: `DNI duplicado (${dniClean})` });
      continue;
    }

    dnisVistos.add(dniClean);
    validos.push({
      apellido_nombres: nombreClean,
      dni: dniClean
    });
  }

  return { validos, errores };
}

export function AspirantesImportModal({ isOpen, onClose, initialConcursoId }) {
  const {
    concursos,
    activeConcursoId,
    aspirantesAll,
    importAspirantes,
    clearAspirantes
  } = useCargos();

  const [targetConcursoId, setTargetConcursoId] = useState(initialConcursoId || activeConcursoId);
  const [targetEtapa, setTargetEtapa] = useState('');
  const [fileName, setFileName] = useState('');
  const [previewValidos, setPreviewValidos] = useState([]);
  const [previewErrores, setPreviewErrores] = useState([]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setTargetConcursoId(initialConcursoId || activeConcursoId);
      setPreviewValidos([]);
      setPreviewErrores([]);
      setFileName('');
      setStatusMsg(null);
      setErrorMsg(null);
    }
  }, [isOpen, initialConcursoId, activeConcursoId]);

  if (!isOpen) return null;

  const selectedConcurso = concursos.find((c) => c.id === targetConcursoId);
  const etapasDisponibles = selectedConcurso ? getEtapasForTipo(selectedConcurso.tipo_id) : [];
  const currentCount = aspirantesAll.filter(
    (a) => a.concurso_id === targetConcursoId && (!targetEtapa || a.etapa === targetEtapa)
  ).length;
  const concursosOperables = concursos.filter((c) => c.estado !== 'cerrado');

  const handleFile = async (file) => {
    if (!file) return;
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.csv') && !ext.endsWith('.txt')) {
      setErrorMsg('Solo se admiten archivos .csv o .txt');
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setFileName(file.name);

    try {
      const text = await file.text();
      const { validos, errores } = parseAspirantesText(text);
      setPreviewValidos(validos);
      setPreviewErrores(errores);
      if (validos.length === 0) {
        setErrorMsg('No se encontraron registros válidos de APELLIDO Y NOMBRES + DNI.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo leer el archivo.');
    }
  };

  const handleImport = async () => {
    if (!targetConcursoId || previewValidos.length === 0) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const count = await importAspirantes(targetConcursoId, previewValidos, targetEtapa || null);
      setStatusMsg(`Se importaron/actualizaron ${count} aspirantes correctamente.`);
      setPreviewValidos([]);
      setPreviewErrores([]);
      setFileName('');
    } catch (err) {
      setErrorMsg(err?.message || 'Error al guardar aspirantes.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!targetConcursoId || currentCount === 0) return;
    if (!window.confirm(`¿Eliminar los ${currentCount} aspirantes cargados en este concurso?`)) {
      return;
    }
    setSaving(true);
    try {
      await clearAspirantes(targetConcursoId);
      setStatusMsg('Lista de aspirantes vaciada.');
    } catch (err) {
      setErrorMsg(err?.message || 'Error al limpiar la lista.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-800 bg-slate-800/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-500/20 text-purple-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-base">
                Lista de Aspirantes por Concurso (CSV / TXT)
              </h3>
              <p className="text-xs text-slate-400">
                Importá APELLIDO Y NOMBRES y DNI para seleccionarlos al adjudicar
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Selector de concurso */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                Concurso Destino
              </label>
              <select
                value={targetConcursoId}
                onChange={(e) => {
                  setTargetConcursoId(e.target.value);
                  setTargetEtapa('');
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
              >
                {concursosOperables.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.titulo} ({c.anio})
                  </option>
                ))}
              </select>
            </div>
            {etapasDisponibles.length > 1 && (
              <div className="sm:w-56">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Etapa del Acto
                </label>
                <select
                  value={targetEtapa}
                  onChange={(e) => setTargetEtapa(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="">General (Todo el acto)</option>
                  {etapasDisponibles.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
                Cargados: <strong className="text-purple-400 font-mono">{currentCount}</strong>
              </span>
              {currentCount > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={saving}
                  title="Vaciar lista actual"
                  className="p-2 rounded-xl bg-rose-950/40 hover:bg-rose-950 text-rose-400 border border-rose-800/50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800 text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
            }}
            onClick={() => document.getElementById('aspirantes-file-input')?.click()}
            className="border-2 border-dashed border-slate-700 hover:border-purple-500 rounded-2xl p-6 text-center bg-slate-950/50 hover:bg-slate-900/60 transition-all cursor-pointer space-y-2"
          >
            <input
              id="aspirantes-file-input"
              type="file"
              accept=".csv,.txt"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <div className="w-11 h-11 mx-auto rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center">
              {fileName ? <FileText className="w-6 h-6" /> : <Upload className="w-6 h-6" />}
            </div>
            <p className="text-sm font-bold text-white">
              {fileName || 'Seleccioná o arrastrá un archivo .CSV o .TXT'}
            </p>
            <p className="text-[11px] text-slate-400">
              Formato por línea: <code className="text-purple-300">APELLIDO, NOMBRES;DNI</code> o{' '}
              <code className="text-purple-300">APELLIDO NOMBRES,DNI</code>
            </p>
          </div>

          {/* Preview */}
          {previewValidos.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-400">
                  Válidos detectados: {previewValidos.length}
                </span>
                {previewErrores.length > 0 && (
                  <span className="font-bold text-amber-400">
                    Omitidos con error: {previewErrores.length}
                  </span>
                )}
              </div>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800 text-slate-300 sticky top-0">
                    <tr>
                      <th className="p-2">Apellido y Nombres</th>
                      <th className="p-2 w-32">DNI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {previewValidos.slice(0, 50).map((a, idx) => (
                      <tr key={idx}>
                        <td className="p-2 text-white font-medium">{a.apellido_nombres}</td>
                        <td className="p-2 font-mono text-purple-300">{a.dni}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {previewValidos.length > 50 && (
                  <p className="p-2 text-center text-[11px] text-slate-500">
                    ... y {previewValidos.length - 50} más
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-800 flex items-center justify-end gap-2 bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            Cerrar
          </button>
          {previewValidos.length > 0 && (
            <button
              type="button"
              onClick={handleImport}
              disabled={saving}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-lg disabled:opacity-50"
            >
              {saving ? 'Importando...' : `Guardar ${previewValidos.length} Aspirantes`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
