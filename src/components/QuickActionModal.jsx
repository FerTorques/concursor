import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useCargos } from '../context/CargosContext';
import { getEtapaMeta } from '../lib/normativeRules';
import { AspiranteAutocomplete } from './AspiranteAutocomplete';
import { User, UserCheck, X, Check, ArrowRightLeft, GraduationCap, TrendingUp, Briefcase, Search } from 'lucide-react';

export function QuickActionModal({
  isOpen,
  cargo,
  actionType,
  onClose,
  onConfirm
}) {
  const { activeConcursoObj, activeConcursoId, activeEtapa, getAspirantesByConcurso } = useCargos();
  const [nombre, setNombre] = useState('');
  const [dni, setDni] = useState('');
  const [aspQuery, setAspQuery] = useState('');
  const inputRef = useRef(null);

  const isAsignar = actionType === 'asignar';
  const targetConcursoId = cargo?.concurso_id || activeConcursoId;
  const targetEtapa = isAsignar ? activeEtapa : cargo?.concurso_asignacion || activeEtapa;

  const aspirantes = useMemo(
    () => getAspirantesByConcurso(targetConcursoId, targetEtapa),
    [getAspirantesByConcurso, targetConcursoId, targetEtapa]
  );

  useEffect(() => {
    if (cargo && isOpen) {
      setNombre(actionType === 'asignar' ? cargo.titular_nombre || '' : cargo.reserva_nombre || '');
      setDni(actionType === 'asignar' ? cargo.titular_dni || '' : cargo.reserva_dni || '');
      setAspQuery('');
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [cargo, isOpen, actionType]);

  const filteredAspirantes = useMemo(() => {
    if (!aspirantes || aspirantes.length === 0) return [];
    const q = aspQuery.trim().toLowerCase();
    if (!q) return aspirantes.slice(0, 8);
    return aspirantes
      .filter(
        (a) =>
          a.apellido_nombres.toLowerCase().includes(q) ||
          a.dni.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [aspirantes, aspQuery]);

  if (!isOpen || !cargo) return null;

  const handleSelectAspirante = (asp) => {
    setNombre(asp.apellido_nombres);
    setDni(asp.dni);
    setAspQuery('');
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    onConfirm({
      cargoId: cargo.id,
      actionType,
      nombre: nombre.trim(),
      dni: dni.trim(),
      concurso_asignacion:
        actionType === 'asignar'
          ? cargo.concurso_asignacion || activeEtapa
          : cargo.concurso_asignacion
    });
    onClose();
  };

  const etapaMeta = getEtapaMeta(isAsignar ? activeEtapa : cargo.concurso_asignacion || activeEtapa);
  const tipoId = etapaMeta.id;
  const TipoIcon =
    tipoId === 'ingreso'
      ? GraduationCap
      : tipoId === 'ascenso_jerarquia'
      ? TrendingUp
      : tipoId === 'traslado_directores'
      ? Briefcase
      : ArrowRightLeft;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div
        className={`relative w-full max-w-md bg-slate-900 border rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 sm:p-6 ${
          isAsignar ? 'border-sky-500/80' : 'border-rose-500/80'
        }`}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl ${
                isAsignar ? 'bg-sky-500/20 text-sky-400' : 'bg-rose-500/20 text-rose-400'
              }`}
            >
              {isAsignar ? <User className="w-6 h-6" /> : <UserCheck className="w-6 h-6" />}
            </div>
            <div>
              <h3 className="font-extrabold text-white text-base">
                {isAsignar ? 'Adjudicar Titular (1° Aspirante)' : 'Registrar Reserva (2° Aspirante)'}
              </h3>
              <p className="text-xs text-slate-400">
                Orden <strong className="text-white font-mono">N° {cargo.orden}</strong> • {cargo.nombre}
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

        {/* Indicador de etapa / concurso activo */}
        <div className="mb-4 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center gap-2 text-xs text-slate-300">
          <TipoIcon className="w-4 h-4 text-sky-400 flex-shrink-0" />
          <span className="truncate">
            Operando en: <strong className="text-white">{etapaMeta.label}</strong>
            {activeConcursoObj?.titulo ? ` (${activeConcursoObj.titulo})` : ''}
          </span>
        </div>

        {/* Selector de aspirante desde lista importada */}
        {aspirantes && aspirantes.length > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-purple-950/25 border border-purple-800/50 space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5" />
              Buscar en lista de aspirantes ({aspirantes.length})
            </label>
            <input
              type="text"
              placeholder="Filtrar por Apellido o DNI..."
              value={aspQuery}
              onChange={(e) => setAspQuery(e.target.value)}
              className="w-full bg-slate-950 border border-purple-700/60 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
            />
            {filteredAspirantes.length > 0 && (
              <div className="max-h-32 overflow-y-auto divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-slate-950">
                {filteredAspirantes.map((asp) => (
                  <button
                    key={asp.id || asp.dni}
                    type="button"
                    onClick={() => handleSelectAspirante(asp)}
                    className="w-full px-2.5 py-1.5 text-left text-xs hover:bg-purple-900/40 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="font-semibold text-white truncate">{asp.apellido_nombres}</span>
                    <span className="font-mono text-[11px] text-purple-300 flex-shrink-0">
                      DNI {asp.dni}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
              Nombre y Apellido del Aspirante
            </label>
            <AspiranteAutocomplete
              inputRef={inputRef}
              value={nombre}
              aspirantes={aspirantes}
              placeholder="Ej. Gómez, María Laura"
              accentColor={isAsignar ? 'sky' : 'rose'}
              onChange={(val) => setNombre(val)}
              onSelectAspirante={(asp) => handleSelectAspirante(asp)}
              inputClassName="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 pr-9 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
              D.N.I. (Opcional)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ej. 28.450.912"
              value={dni}
              onChange={(e) => setDni(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 font-mono"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-3 sm:py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`flex-1 sm:flex-none px-5 py-3 sm:py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg ${
                isAsignar
                  ? 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-950/40'
                  : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-950/40'
              }`}
            >
              <Check className="w-4 h-4 stroke-[3]" />
              {isAsignar ? 'Confirmar Adjudicación' : 'Completar Reserva'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
