import React, { useState, useEffect } from 'react';
import { useCargos } from '../context/CargosContext';
import { parsearPdfPlanilla } from '../lib/pdfParser';
import { aplicarReglasNormativas } from '../lib/normativeRules';
import { CARGO_TARGET_FIELDS } from '../lib/cargoNormalizer';
import { parseCsvText, autoMapCsvColumns, applyCsvMapping } from '../lib/csvCargosParser';
import {
  Upload,
  FileText,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Plus,
  Trash2,
  X,
  FileCheck,
  RefreshCw,
  Columns
} from 'lucide-react';

export function PdfImportModal({ isOpen, onClose, onSaveBatch }) {
  const { concursos, activeConcursoId } = useCargos();
  const [targetConcursoId, setTargetConcursoId] = useState(activeConcursoId || '');
  const [importMode, setImportMode] = useState('pdf'); // 'pdf' | 'csv'
  const [file, setFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [aplicarReglas55, setAplicarReglas55] = useState(false);

  // Estado CSV + mapeo de columnas
  const [csvRawText, setCsvRawText] = useState('');
  const [csvHasHeader, setCsvHasHeader] = useState(true);
  const [csvInheritRegion, setCsvInheritRegion] = useState(true);
  const [csvParsed, setCsvParsed] = useState(null); // { headers, rows, delimiter }
  const [csvMapping, setCsvMapping] = useState({});

  const [parseReport, setParseReport] = useState(null);
  const [previewRows, setPreviewRows] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);
  const [activeTab, setActiveTab] = useState('upload'); // 'upload' | 'mapping' | 'preview' | 'logs'

  useEffect(() => {
    if (isOpen && activeConcursoId) {
      setTargetConcursoId(activeConcursoId);
    }
  }, [isOpen, activeConcursoId]);

  if (!isOpen) return null;

  const concursosAbiertos = concursos.filter((c) => c.estado !== 'cerrado');

  const handlePdfFile = async (selectedFile) => {
    setFile(selectedFile);
    setErrorMsg(null);
    setIsProcessing(true);

    const esConcurso55 = /55|47|4798|4409/i.test(selectedFile.name);
    const usarReglas = aplicarReglas55 || esConcurso55;
    if (esConcurso55 && !aplicarReglas55) {
      setAplicarReglas55(true);
    }

    try {
      const result = await parsearPdfPlanilla(selectedFile, { aplicarReglas: usarReglas });
      setPreviewRows(result.cargos);
      setParseReport(result.reporte);
      setActiveTab('preview');
    } catch (err) {
      console.error('Error al procesar el PDF:', err);
      setErrorMsg(`Error al procesar el PDF: ${err.message || 'No se pudo leer el contenido'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const prepareCsvMapping = (rawText, hasHeader = csvHasHeader) => {
    const parsed = parseCsvText(rawText, { hasHeader });
    if (parsed.rows.length === 0) {
      setErrorMsg('No se encontraron filas de datos en el CSV.');
      return;
    }
    setErrorMsg(null);
    setCsvRawText(rawText);
    setCsvParsed(parsed);
    setCsvMapping(autoMapCsvColumns(parsed.headers));
    setActiveTab('mapping');
  };

  const handleCsvFile = async (selectedFile) => {
    setFile(selectedFile);
    setErrorMsg(null);
    try {
      const text = await selectedFile.text();
      prepareCsvMapping(text, csvHasHeader);
    } catch (err) {
      setErrorMsg(`Error al leer el CSV: ${err.message}`);
    }
  };

  const handleFileChange = async (selectedFile) => {
    if (!selectedFile) return;
    const lowerName = selectedFile.name.toLowerCase();
    if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
      setImportMode('csv');
      await handleCsvFile(selectedFile);
      return;
    }
    if (selectedFile.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
      setImportMode('pdf');
      await handlePdfFile(selectedFile);
      return;
    }
    setErrorMsg('Formato no soportado. Seleccioná un archivo .pdf, .csv, .tsv o .txt');
  };

  const handleApplyCsvMapping = () => {
    if (!csvParsed) return;
    const mappedValues = Object.values(csvMapping);
    if (!mappedValues.includes('nombre') && !mappedValues.includes('bp')) {
      setErrorMsg('Mapeá al menos una columna a "Nombre / Establecimiento" o "B.P. N°".');
      return;
    }

    let cargos = applyCsvMapping(csvParsed.rows, csvMapping, { inheritRegion: csvInheritRegion });
    if (cargos.length === 0) {
      setErrorMsg('No se generaron vacantes válidas con el mapeo seleccionado.');
      return;
    }

    let reporte = {
      exclusiones: 0,
      inclusiones: 0,
      rectificaciones: 0,
      logs: [`Importación CSV completada: ${cargos.length} cargos mapeados (${csvParsed.headers.length} columnas).`]
    };

    if (aplicarReglas55) {
      const res = aplicarReglasNormativas(cargos);
      cargos = res.cargos;
      reporte = res.reporte;
    }

    setErrorMsg(null);
    setPreviewRows(cargos);
    setParseReport(reporte);
    setActiveTab('preview');
  };

  const handleLoadSample = () => {
    setIsProcessing(true);
    setErrorMsg(null);
    setTimeout(() => {
      const rawSample = [
        { orden: 1, region: "REGION I - Nueva Pompeya", nombre: "B.P. N° 189 'Héroes de Malvinas'", bp: "189", cat: "3ª", mod: "Pública", zona: "ZU 4", jornada: "Simple", localidad: "Misión Nueva Pompeya", origen: "JUBILACIÓN - RES. N° 1102/24" },
        { orden: 28, region: "REGION IV A - Pres. Roque Sáenz Peña", nombre: "B.P. N° 45 'Mariano Moreno'", bp: "45", cat: "1ª", mod: "Pública", zona: "ZU 1", jornada: "Simple", localidad: "Presidencia Roque Sáenz Peña", origen: "JUBILACIÓN - RES. N° 4110/25" },
        { orden: 99, region: "REGION VIII A - Las Breñas", nombre: "B.P. N° 218 'José Hernández'", bp: "218", cat: "2ª", mod: "Pública", zona: "ZU 2", jornada: "Simple", localidad: "Campo Largo", origen: "JUBILACIÓN - RES. N° 3201/25" },
        { orden: 115, region: "REGION VIII A - Las Breñas", nombre: "B.P. N° 350 'Horacio Quiroga'", bp: "350", cat: "3ª", mod: "Pública", zona: "ZU 3", jornada: "Simple", localidad: "Campo Largo", origen: "FALLECIMIENTO - RES. N° 1400/25" },
        { orden: 140, region: "REGION IX - Misión Nueva Pompeya", nombre: "B.P. N° 453", bp: "453", cat: "3ª", mod: "Pública", zona: "ZU 4", jornada: "Simple", localidad: "El Sauzalito", origen: "REVISIÓN" },
        { orden: 144, region: "REGION IX - Castelli / Miraflores", nombre: "B.P. N° 499", bp: "499", cat: "3ª", mod: "Pública", zona: "ZU 4", jornada: "Simple", localidad: "Miraflores", origen: "REVISIÓN" },
        { orden: 185, region: "REGION X B - Resistencia", nombre: "B.P. N° 1 'Nicolás Avellaneda'", bp: "1", cat: "1ª", mod: "Pública", zona: "ZU 1", jornada: "Simple", localidad: "Resistencia", origen: "JUBILACIÓN ORDINARIA - RES. N° 3980/25" }
      ];

      const res = aplicarReglasNormativas(rawSample);
      setPreviewRows(res.cargos);
      setParseReport(res.reporte);
      setActiveTab('preview');
      setIsProcessing(false);
    }, 300);
  };

  const handleUpdateField = (index, field, value) => {
    setPreviewRows((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleDeleteRow = (index) => {
    setPreviewRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddNewRow = () => {
    const nextOrden = previewRows.length > 0 ? Math.max(...previewRows.map((r) => Number(r.orden) || 0)) + 1 : 1;
    const newRow = {
      id: `cargo-manual-${Date.now()}`,
      orden: nextOrden,
      region: "REGION X B - Resistencia",
      nombre: "Nueva Biblioteca / Establecimiento",
      bp: "",
      cat: "1ª",
      mod: "Pública",
      zona: "ZU 1",
      jornada: "Simple",
      localidad: "Resistencia",
      origen: "AGREGADO MANUAL EN ACTO",
      estado: "disponible",
      titular_nombre: "",
      titular_dni: "",
      reserva_nombre: "",
      reserva_dni: "",
      etiqueta_normativa: "",
      observaciones: ""
    };
    setPreviewRows([newRow, ...previewRows]);
  };

  const handleConfirmAndSave = () => {
    if (previewRows.length === 0) return;
    onSaveBatch(previewRows, targetConcursoId || activeConcursoId, { mode: 'replace' });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-5xl bg-slate-900 border border-slate-700 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[94vh] sm:max-h-[92vh] flex flex-col">
        {/* Cabecera */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-800 bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-600/20 text-sky-400 border border-sky-500/30">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                Importador de Cargos Vacantes (PDF / CSV)
              </h2>
              <p className="text-xs text-slate-400">
                Detección automática de columnas en PDF oficial o carga flexible por CSV con mapeo de columnas
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selector de Concurso Destino */}
        <div className="px-6 py-3 bg-slate-950/60 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="text-xs font-bold uppercase tracking-wider text-sky-400">
            Aplicar cargos en el concurso:
          </label>
          <select
            value={targetConcursoId}
            onChange={(e) => setTargetConcursoId(e.target.value)}
            className="sm:w-96 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
          >
            {concursosAbiertos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titulo} ({c.anio})
              </option>
            ))}
          </select>
        </div>

        {/* Pestañas */}
        <div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-800 text-xs font-bold overflow-x-auto">
          <button
            onClick={() => setActiveTab('upload')}
            className={`py-2 px-3 border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'upload' ? 'border-sky-500 text-sky-400' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            1. Cargar PDF o CSV
          </button>
          {csvParsed && (
            <button
              onClick={() => setActiveTab('mapping')}
              className={`py-2 px-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'mapping' ? 'border-sky-500 text-sky-400' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              Mapeo CSV ({csvParsed.headers.length} cols)
            </button>
          )}
          <button
            onClick={() => setActiveTab('preview')}
            disabled={previewRows.length === 0}
            className={`py-2 px-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'preview' ? 'border-sky-500 text-sky-400' : 'border-transparent text-slate-400 hover:text-slate-200 disabled:opacity-40'
            }`}
          >
            2. Vista Previa Editable ({previewRows.length})
          </button>
          {parseReport && (
            <button
              onClick={() => setActiveTab('logs')}
              className={`py-2 px-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'logs' ? 'border-sky-500 text-sky-400' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              3. Auditoría ({parseReport.logs.length})
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="mx-6 mt-4 p-3.5 bg-rose-950/40 border border-rose-800/80 rounded-xl text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'upload' && (
            <div className="space-y-5">
              {/* Selector de formato */}
              <div className="flex items-center gap-2 bg-slate-950/60 p-1 rounded-xl border border-slate-800 w-fit">
                <button
                  type="button"
                  onClick={() => setImportMode('pdf')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    importMode === 'pdf'
                      ? 'bg-sky-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Planilla PDF Oficial
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('csv')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    importMode === 'csv'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  CSV / Planilla (Mapeo de Columnas)
                </button>
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) {
                    handleFileChange(e.dataTransfer.files[0]);
                  }
                }}
                className="border-2 border-dashed border-slate-700 hover:border-sky-500 rounded-2xl p-7 text-center bg-slate-950/50 hover:bg-slate-900/60 transition-all flex flex-col items-center justify-center space-y-3 cursor-pointer"
                onClick={() => document.getElementById('cargo-file-input').click()}
              >
                <input
                  id="cargo-file-input"
                  type="file"
                  accept=".pdf,.csv,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />
                <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-400 border border-sky-500/20 flex items-center justify-center shadow-inner">
                  {isProcessing ? (
                    <RefreshCw className="w-6 h-6 animate-spin" />
                  ) : importMode === 'csv' ? (
                    <FileSpreadsheet className="w-6 h-6 text-emerald-400" />
                  ) : (
                    <FileText className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">
                    {file ? file.name : importMode === 'csv'
                      ? 'Arrastra aquí tu archivo CSV / TSV o haz clic para seleccionarlo'
                      : 'Arrastra aquí la "Planilla Anexa I (PDF)"'}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1">
                    {importMode === 'csv'
                      ? 'Soporta separadores (; , tabulador) y te permite elegir qué columna corresponde a cada campo.'
                      : 'Detecta automáticamente orientación (vertical/apaisado), regiones, subcategorías y orden real de columnas.'}
                  </p>
                </div>
              </div>

              {importMode === 'csv' && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-300 block">
                    O pegá directamente filas copiadas desde Excel / LibreOffice Calc / CSV:
                  </label>
                  <textarea
                    rows={4}
                    value={csvRawText}
                    onChange={(e) => setCsvRawText(e.target.value)}
                    placeholder="ORDEN;REGION;BP;NOMBRE;MOD;CAT;JORNADA;ZONA;LOCALIDAD;ORIGEN&#10;1;REGION I;86;DE LA E.E.P. Nº 821;Escolar;2ª;Completa;ZU5;El Sauzalito;J.O.M..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!csvRawText.trim()}
                      onClick={() => prepareCsvMapping(csvRawText, csvHasHeader)}
                      className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white"
                    >
                      Analizar Columnas del Texto Pegado
                    </button>
                  </div>
                </div>
              )}

              {/* Reglas normativas opcionales */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-start gap-3">
                <input
                  id="toggle-reglas-55"
                  type="checkbox"
                  checked={aplicarReglas55}
                  onChange={(e) => setAplicarReglas55(e.target.checked)}
                  className="mt-0.5 rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-sky-500"
                />
                <label htmlFor="toggle-reglas-55" className="text-xs text-slate-300 cursor-pointer space-y-0.5">
                  <span className="font-bold text-white block">
                    Aplicar rectificaciones normativas RES-2026-4798 y RES-2026-4409 (solo Concurso Traslado N°55 / Ingreso N°47)
                  </span>
                  <span className="text-slate-400 block">
                    Desactivalo para otros concursos (ej. Directores N°22 / Ascenso N°14) para no alterar órdenes 55, 99, 115, 140 ni 144.
                  </span>
                </label>
              </div>

              <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    ¿Quieres probar sin subir un archivo ahora?
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Carga el lote de prueba oficial de la Provincia del Chaco con un clic.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  disabled={isProcessing}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 whitespace-nowrap"
                >
                  Cargar Lote de Prueba Oficial
                </button>
              </div>
            </div>
          )}

          {activeTab === 'mapping' && csvParsed && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
                <div className="text-xs text-slate-300">
                  Se detectaron <strong className="text-emerald-400">{csvParsed.rows.length}</strong> filas y{' '}
                  <strong className="text-sky-400">{csvParsed.headers.length}</strong> columnas (separador:{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                    {csvParsed.delimiter === '\t' ? 'TAB' : csvParsed.delimiter}
                  </code>).
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={csvHasHeader}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setCsvHasHeader(next);
                        prepareCsvMapping(csvRawText, next);
                      }}
                    />
                    1ª fila es encabezado
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={csvInheritRegion}
                      onChange={(e) => setCsvInheritRegion(e.target.checked)}
                    />
                    Heredar región si viene vacía
                  </label>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/80 text-slate-300 uppercase text-[11px]">
                    <tr>
                      <th className="p-2.5">Columna en CSV</th>
                      <th className="p-2.5">Campo en Concursor</th>
                      <th className="p-2.5">Muestra (primeras filas)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {csvParsed.headers.map((header, colIdx) => (
                      <tr key={colIdx} className="hover:bg-slate-900/50">
                        <td className="p-2.5 font-bold text-white whitespace-nowrap">{header}</td>
                        <td className="p-2.5">
                          <select
                            value={csvMapping[colIdx] || ''}
                            onChange={(e) =>
                              setCsvMapping((prev) => ({ ...prev, [colIdx]: e.target.value }))
                            }
                            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-sky-300 font-semibold focus:outline-none focus:border-sky-500"
                          >
                            <option value="">-- Ignorar columna --</option>
                            {CARGO_TARGET_FIELDS.map((f) => (
                              <option key={f.key} value={f.key}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2.5 text-slate-400 font-mono text-[11px] max-w-md truncate">
                          {csvParsed.rows
                            .slice(0, 3)
                            .map((r) => r[colIdx] || '—')
                            .join(' | ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyCsvMapping}
                  className="px-5 py-2.5 text-xs font-black rounded-xl bg-sky-600 hover:bg-sky-500 text-white shadow"
                >
                  Generar Vista Previa de Cargos
                </button>
              </div>
            </div>
          )}

          {activeTab === 'preview' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-300 font-bold">
                    Lote a Sincronizar: <strong className="text-sky-400 font-mono text-sm">{previewRows.length}</strong> vacantes
                  </span>
                  {parseReport && (parseReport.inclusiones > 0 || parseReport.exclusiones > 0 || parseReport.rectificaciones > 0) && (
                    <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 font-semibold">
                      +{parseReport.inclusiones} inclusiones • {parseReport.exclusiones} exclusiones • {parseReport.rectificaciones} rectificaciones
                    </span>
                  )}
                </div>
                <button
                  onClick={handleAddNewRow}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar Vacante Manual
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 max-h-[48vh]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/90 text-slate-300 sticky top-0 z-10 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="p-2.5">Orden</th>
                      <th className="p-2.5">Región</th>
                      <th className="p-2.5">Establecimiento / Biblioteca</th>
                      <th className="p-2.5">B.P.</th>
                      <th className="p-2.5">Cat / Mod</th>
                      <th className="p-2.5">Zona / Jornada</th>
                      <th className="p-2.5">Localidad</th>
                      <th className="p-2.5">Origen de la Vacante</th>
                      <th className="p-2.5">Estado</th>
                      <th className="p-2.5 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-medium">
                    {previewRows.map((row, idx) => (
                      <tr
                        key={row.id || idx}
                        className={`hover:bg-slate-800/30 transition-colors ${
                          row.estado === 'no_habilitada' ? 'bg-slate-900/80 opacity-60' : ''
                        }`}
                      >
                        <td className="p-2 font-mono font-bold text-sky-400">
                          <input
                            type="number"
                            value={row.orden}
                            onChange={(e) => handleUpdateField(idx, 'orden', parseInt(e.target.value, 10))}
                            className="w-14 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-center font-bold text-white focus:outline-none focus:border-sky-500"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.region}
                            onChange={(e) => handleUpdateField(idx, 'region', e.target.value)}
                            className="w-40 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.nombre}
                            onChange={(e) => handleUpdateField(idx, 'nombre', e.target.value)}
                            className="w-56 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white font-semibold focus:outline-none focus:border-sky-500"
                          />
                          {row.etiqueta_normativa && (
                            <span className="block text-[10px] text-amber-400 font-semibold mt-0.5">
                              {row.etiqueta_normativa}
                            </span>
                          )}
                        </td>
                        <td className="p-2 font-mono">
                          <input
                            type="text"
                            value={row.bp}
                            onChange={(e) => handleUpdateField(idx, 'bp', e.target.value)}
                            className="w-14 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-300 text-center font-mono focus:outline-none focus:border-sky-500"
                          />
                        </td>
                        <td className="p-2 text-slate-400">
                          <span>{row.cat} / {row.mod}</span>
                        </td>
                        <td className="p-2 text-slate-400">
                          <span>{row.zona} / {row.jornada}</span>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.localidad}
                            onChange={(e) => handleUpdateField(idx, 'localidad', e.target.value)}
                            className="w-28 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-rose-300 font-medium focus:outline-none focus:border-sky-500"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.origen || ''}
                            onChange={(e) => handleUpdateField(idx, 'origen', e.target.value)}
                            className="w-56 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-sky-500"
                            placeholder="Origen de la vacante..."
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={row.estado}
                            onChange={(e) => handleUpdateField(idx, 'estado', e.target.value)}
                            className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-300 font-bold focus:outline-none focus:border-sky-500"
                          >
                            <option value="disponible">disponible</option>
                            <option value="asignada">asignada</option>
                            <option value="reservada">reservada</option>
                            <option value="no_habilitada">no_habilitada</option>
                          </select>
                        </td>
                        <td className="p-2 text-center">
                          <button
                            onClick={() => handleDeleteRow(idx)}
                            className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                            title="Eliminar fila"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'logs' && parseReport && (
            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                Historial de Auditoría de Importación:
              </span>
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 font-mono text-xs max-h-[50vh] overflow-y-auto">
                {parseReport.logs.map((log, i) => (
                  <div key={i} className="flex items-start gap-2 text-slate-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                    <span>{log}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between p-4 px-6 border-t border-slate-800 bg-slate-800/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            Cancelar
          </button>

          {previewRows.length > 0 && (
            <button
              type="button"
              onClick={handleConfirmAndSave}
              className="px-6 py-2.5 text-xs font-black rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white shadow-lg shadow-emerald-950/40 flex items-center gap-2 transition-all"
            >
              <FileCheck className="w-4 h-4" />
              Confirmar y Cargar a la Base de Datos ({previewRows.length} vacantes)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
