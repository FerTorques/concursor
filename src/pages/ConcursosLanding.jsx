import React from 'react';
import { useCargos } from '../context/CargosContext';
import { Navbar } from '../components/Navbar';
import { getTipoConcursoMeta } from '../lib/normativeRules';
import {
  ArrowRight,
  ArrowRightLeft,
  GraduationCap,
  TrendingUp,
  Briefcase,
  Lock,
  Radio
} from 'lucide-react';

function getTipoIcon(tipoId) {
  switch (tipoId) {
    case 'ingreso':
      return GraduationCap;
    case 'ascenso_jerarquia':
      return TrendingUp;
    case 'traslado_directores':
      return Briefcase;
    default:
      return ArrowRightLeft;
  }
}

export function ConcursosLanding({ onNavigate }) {
  const { concursos, tiposConcurso, loading } = useCargos();

  const visibles = concursos.filter((c) => c.estado === 'activo' || c.estado === 'cerrado');
  const activos = visibles.filter((c) => c.estado === 'activo');
  const cerrados = visibles.filter((c) => c.estado === 'cerrado');

  const renderCard = (c) => {
    const tipoMeta = getTipoConcursoMeta(c.tipo_id, tiposConcurso);
    const TipoIcon = getTipoIcon(c.tipo_id);
    const isClosed = c.estado === 'cerrado';

    return (
      <div
        key={c.id}
        onClick={() => onNavigate(`/concurso/${c.slug || c.id}`)}
        className={`rounded-2xl border p-5 transition-all cursor-pointer flex flex-col justify-between gap-4 ${
          isClosed
            ? 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
            : 'bg-slate-900 border-slate-700 hover:border-sky-400 shadow-lg hover:shadow-sky-950/30'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`p-2.5 rounded-xl ${
                  isClosed ? 'bg-slate-800 text-slate-400' : 'bg-sky-500/20 text-sky-400'
                }`}
              >
                <TipoIcon className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300 block">
                  {tipoMeta.shortLabel || tipoMeta.label} • {c.anio}
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-white leading-snug">
                  {c.titulo}
                </h2>
              </div>
            </div>

            {isClosed ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-800 text-slate-300 border border-slate-700 flex-shrink-0">
                <Lock className="w-3 h-3" />
                CERRADO
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                EN VIVO
              </span>
            )}
          </div>

          {c.descripcion && (
            <p className="text-xs text-slate-400 line-clamp-2">{c.descripcion}</p>
          )}
        </div>

        <button
          type="button"
          className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
            isClosed
              ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              : 'bg-sky-600 hover:bg-sky-500 text-white'
          }`}
        >
          <Radio className="w-4 h-4" />
          <span>{isClosed ? 'Ver Tabla Final (Solo Lectura)' : 'Abrir Pizarra en Vivo'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar
        projectorMode={false}
        onToggleProjector={() => {}}
        soundEnabled={false}
        onToggleSound={() => {}}
        currentRoute="/"
        onNavigate={onNavigate}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
        <div className="border-b border-slate-800 pb-5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 mb-2">
            <Radio className="w-3.5 h-3.5" />
            PIZARRAS PÚBLICAS DE CONCURSOS DOCENTES
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Concursos Habilitados y Archivo Histórico
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Seleccioná un concurso
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 space-y-3">
            <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
            <p className="font-semibold text-sm">Cargando concursos...</p>
          </div>
        ) : (
          <>
            {/* Concursos Activos */}
            <section className="space-y-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-emerald-400 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Concursos en Vivo ({activos.length})
              </h2>
              {activos.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-900/50 border border-slate-800 text-center text-sm text-slate-400">
                  No hay concursos activos en este momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{activos.map(renderCard)}</div>
              )}
            </section>

            {/* Concursos Cerrados */}
            {cerrados.length > 0 && (
              <section className="space-y-4 pt-4 border-t border-slate-800/80">
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  Archivo de Concursos Finalizados ({cerrados.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {cerrados.map(renderCard)}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
