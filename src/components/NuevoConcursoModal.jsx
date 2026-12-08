import React, { useState } from 'react';
import { useCargos } from '../context/CargosContext';
import { Plus, X, Layers, AlertCircle } from 'lucide-react';

export function NuevoConcursoModal({ isOpen, onClose, onCreated }) {
  const { tiposConcurso, createConcurso } = useCargos();
  const [tipoId, setTipoId] = useState(tiposConcurso[0]?.id || 'ascenso_jerarquia');
  const [titulo, setTitulo] = useState('');
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [estado, setEstado] = useState('activo');
  const [descripcion, setDescripcion] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  if (!isOpen) return null;

  const selectedTipo = tiposConcurso.find((t) => t.id === tipoId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!titulo.trim()) {
      setErrorMsg('Ingresá un título para el concurso.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await createConcurso({
        tipo_id: tipoId,
        titulo: titulo.trim(),
        anio: Number(anio) || new Date().getFullYear(),
        estado,
        descripcion: descripcion.trim()
      });
      setTitulo('');
      setDescripcion('');
      if (onCreated) onCreated(created);
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Error al crear el concurso.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-700 rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-base">Crear Nuevo Concurso</h3>
              <p className="text-xs text-slate-400">
                Habilitá una nueva edición para operar vacantes y aspirantes
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-950/50 border border-rose-800 text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
              Tipo de Concurso
            </label>
            <select
              value={tipoId}
              onChange={(e) => setTipoId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
            >
              {tiposConcurso.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            {selectedTipo?.descripcion && (
              <p className="text-[11px] text-slate-400 mt-1.5">{selectedTipo.descripcion}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
              Título del Concurso
            </label>
            <input
              type="text"
              required
              placeholder="Ej. Concurso de Ascenso de Jerarquía N° 12 / 2027"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                Año
              </label>
              <input
                type="number"
                min="2020"
                max="2050"
                value={anio}
                onChange={(e) => setAnio(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                Estado Inicial
              </label>
              <select
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              >
                <option value="activo">Activo (visible y operable)</option>
                <option value="borrador">Borrador (solo admin)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
              Descripción / Normativa (opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Ej. Ley 647-E - Resolución ministerial..."
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-2 shadow-lg disabled:opacity-50"
            >
              {saving ? (
                <span>Creando...</span>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Crear Concurso</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
