import React, { useState, useMemo, useEffect } from 'react';
import { useCargos, computeConcursoStats } from '../context/CargosContext';
import { Navbar } from '../components/Navbar';
import { StatCounters } from '../components/StatCounters';
import { CargoCard } from '../components/CargoCard';
import { CargoDetailModal } from '../components/CargoDetailModal';
import { LibraryMapModal } from '../components/LibraryMapModal';
import { getReglasForTipo, getEtapaMeta } from '../lib/normativeRules';
import { playChime } from '../lib/sound';
import {
  Search,
  Filter,
  RotateCcw,
  Sparkles,
  Layers,
  CheckCircle2,
  UserCheck,
  Ban,
  Radio,
  X,
  LayoutGrid,
  List,
  ArrowRightLeft,
  GraduationCap,
  TrendingUp,
  Briefcase,
  ArrowUp,
  ArrowLeft,
  Lock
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

export function PublicBoard({ onNavigate, concursoSlugOrId = null }) {
  const {
    concursos,
    tiposConcurso,
    activeConcursoObj,
    getCargosByConcurso,
    loading,
    lastUpdatedId,
    lastUpdateNotice
  } = useCargos();

  const targetConcurso = useMemo(() => {
    if (concursoSlugOrId && concursos.length > 0) {
      const bySlugOrId = concursos.find(
        (c) => c.slug === concursoSlugOrId || c.id === concursoSlugOrId
      );
      if (bySlugOrId) return bySlugOrId;
    }
    return activeConcursoObj;
  }, [concursoSlugOrId, concursos, activeConcursoObj]);

  const cargos = useMemo(
    () => (targetConcurso ? getCargosByConcurso(targetConcurso.id) : []),
    [targetConcurso, getCargosByConcurso]
  );

  const reglas = useMemo(
    () => getReglasForTipo(targetConcurso?.tipo_id, tiposConcurso),
    [targetConcurso, tiposConcurso]
  );

  const concursoStats = useMemo(
    () => computeConcursoStats(cargos, targetConcurso?.tipo_id),
    [cargos, targetConcurso]
  );

  const activeEtapaId = targetConcurso?.etapa_activa || reglas.etapas[0]?.id || 'traslado';
  const activeEtapaMeta = getEtapaMeta(activeEtapaId);

  const isClosed = targetConcurso?.estado === 'cerrado';
  const TipoIcon = getTipoIcon(reglas.tipoId);

  const [projectorMode, setProjectorMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [viewMode, setViewMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'cards' : 'table'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEstado, setSelectedEstado] = useState('todos');
  const [selectedRegion, setSelectedRegion] = useState('todas');
  const [selectedCargo, setSelectedCargo] = useState(null);
  const [mapCargo, setMapCargo] = useState(null);
  const [showLiveBanner, setShowLiveBanner] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 320);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const isAdjudicacion =
      lastUpdateNotice?.estado === 'asignada' || lastUpdateNotice?.estado === 'reservada';

    if (
      lastUpdateNotice &&
      isAdjudicacion &&
      !isClosed &&
      (!lastUpdateNotice.concurso_id || lastUpdateNotice.concurso_id === targetConcurso?.id)
    ) {
      if (soundEnabled) {
        if (lastUpdateNotice.estado === 'reservada') playChime('reserve');
        else playChime('assign');
      }
      setShowLiveBanner(true);
      const timer = setTimeout(() => setShowLiveBanner(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [lastUpdateNotice, soundEnabled, isClosed, targetConcurso?.id]);

  const regionesDisponibles = useMemo(() => {
    const setReg = new Set(cargos.map((c) => c.region).filter(Boolean));
    return ['todas', ...Array.from(setReg).sort()];
  }, [cargos]);

  const filteredCargos = useMemo(() => {
    return cargos.filter((c) => {
      if (selectedEstado !== 'todos') {
        const isEtapaFilter = reglas.etapas.some((et) => et.id === selectedEstado);
        if (isEtapaFilter) {
          if (c.concurso_asignacion !== selectedEstado || c.estado === 'disponible') return false;
        } else if (c.estado !== selectedEstado) {
          return false;
        }
      }
      if (selectedRegion !== 'todas' && c.region !== selectedRegion) {
        return false;
      }
      if (searchTerm.trim() !== '') {
        const query = searchTerm.toLowerCase().trim();
        const matchOrden = c.orden.toString().includes(query);
        const matchNombre = c.nombre.toLowerCase().includes(query);
        const matchLocalidad = c.localidad.toLowerCase().includes(query);
        const matchBp = c.bp ? c.bp.toString().toLowerCase().includes(query) : false;
        const matchRegion = c.region.toLowerCase().includes(query);
        const matchTitular = c.titular_nombre ? c.titular_nombre.toLowerCase().includes(query) : false;

        return matchOrden || matchNombre || matchLocalidad || matchBp || matchRegion || matchTitular;
      }
      return true;
    });
  }, [cargos, selectedEstado, selectedRegion, searchTerm]);

  return (
    <div
      className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col ${
        projectorMode ? 'text-lg select-none' : ''
      }`}
    >
      <Navbar
        projectorMode={projectorMode}
        onToggleProjector={() => setProjectorMode(!projectorMode)}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled(!soundEnabled)}
        currentRoute={`/concurso/${concursoSlugOrId || ''}`}
        onNavigate={onNavigate}
      />

      {showLiveBanner &&
        lastUpdateNotice &&
        (lastUpdateNotice.estado === 'asignada' || lastUpdateNotice.estado === 'reservada') &&
        !isClosed && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 pointer-events-none">
            <div className="pointer-events-auto w-full max-w-xl bg-gradient-to-br from-amber-400 via-yellow-400 to-amber-500 text-slate-950 p-6 sm:p-8 rounded-3xl shadow-[0_25px_70px_-15px_rgba(251,191,36,0.65)] border-4 border-yellow-100 animate-fadeIn">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-slate-950 text-amber-400 shadow-lg">
                    <Radio className="w-7 h-7 animate-pulse" />
                  </div>
                  <div>
                    <span className="text-xs sm:text-sm font-black uppercase tracking-widest text-slate-900/90 block">
                      ¡Pizarra Actualizada en Vivo!
                    </span>
                    <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-slate-950 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                      {lastUpdateNotice.estado === 'reservada' ? 'Reserva Registrada' : 'Cargo Adjudicado'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setShowLiveBanner(false)}
                  className="p-1.5 rounded-xl bg-slate-950/10 hover:bg-slate-950/20 text-slate-950 transition-colors"
                  aria-label="Cerrar notificación"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-950/10 rounded-2xl p-4 sm:p-5 border border-slate-950/15 space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="px-3 py-1 rounded-xl bg-slate-950 text-white font-mono font-black text-lg sm:text-2xl">
                    Orden N° {lastUpdateNotice.orden}
                  </span>
                </div>
                <p className="text-lg sm:text-2xl font-black text-slate-950 leading-snug">
                  {lastUpdateNotice.nombre}
                </p>
                {(lastUpdateNotice.titular_nombre || lastUpdateNotice.reserva_nombre) && (
                  <div className="pt-2 border-t border-slate-950/15 space-y-1 text-sm sm:text-base font-bold text-slate-900">
                    {lastUpdateNotice.titular_nombre && (
                      <p>
                        Titular: <span className="font-black">{lastUpdateNotice.titular_nombre}</span>
                      </p>
                    )}
                    {lastUpdateNotice.reserva_nombre && (
                      <p>
                        Reserva: <span className="font-black">{lastUpdateNotice.reserva_nombre}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* Cabecera del Concurso */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 border-b border-slate-800 pb-4 sm:pb-5">
          <div>
            <div className="flex items-center flex-wrap gap-2 mb-2">
              {!projectorMode && (
                <button
                  onClick={() => onNavigate('/')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Todos los concursos
                </button>
              )}
              {isClosed ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-black bg-slate-800 text-slate-300 border border-slate-600">
                  <Lock className="w-3 h-3" />
                  CONCURSO CERRADO • TABLA FINAL
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  PIZARRA PÚBLICA EN DIRECTO
                </span>
              )}
              {projectorMode && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500 text-slate-950 uppercase tracking-wider">
                  Modo Proyector Activo
                </span>
              )}
            </div>

            <h1
              className={`font-extrabold tracking-tight text-white leading-tight ${
                projectorMode ? 'text-3xl sm:text-4xl' : 'text-xl sm:text-3xl'
              }`}
            >
              {targetConcurso?.titulo || 'Pizarra de Concurso'}
            </h1>

            <div className="mt-2.5 sm:mt-3">
              {(() => {
                const bannerTheme =
                  activeEtapaMeta.color === 'purple'
                    ? {
                        wrap: 'from-purple-600/30 via-purple-500/20 to-fuchsia-500/20 border-purple-400',
                        iconBg: 'bg-purple-400 text-slate-950',
                        label: 'text-purple-300'
                      }
                    : activeEtapaMeta.color === 'rose'
                    ? {
                        wrap: 'from-rose-600/30 via-rose-500/20 to-pink-500/20 border-rose-400',
                        iconBg: 'bg-rose-400 text-slate-950',
                        label: 'text-rose-300'
                      }
                    : {
                        wrap: 'from-sky-600/30 via-sky-500/20 to-cyan-500/20 border-sky-400',
                        iconBg: 'bg-sky-400 text-slate-950',
                        label: 'text-sky-300'
                      };
                return (
                  <div
                    className={`inline-flex items-center gap-2.5 sm:gap-3 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl sm:rounded-2xl border-2 bg-gradient-to-r ${bannerTheme.wrap} text-white shadow-lg ${
                      projectorMode ? 'text-lg sm:text-xl font-extrabold px-5 py-3' : 'text-xs sm:text-base font-extrabold'
                    }`}
                  >
                    <span className={`p-1.5 rounded-xl ${bannerTheme.iconBg} flex-shrink-0 shadow-sm`}>
                      <TipoIcon className={projectorMode ? 'w-5 h-5' : 'w-4 h-4'} />
                    </span>
                    <span>
                      <span className={`${bannerTheme.label} font-black uppercase tracking-wider mr-1.5 sm:mr-2`}>
                        {reglas.etapas.length > 1 ? 'CONCURSO ACTIVO:' : ''}
                      </span>
                      <span className="text-white font-extrabold">
                        {activeEtapaMeta.label}
                      </span>
                      <span className="text-slate-200 font-semibold text-xs sm:text-sm ml-1.5">
                        {activeEtapaMeta.permiteReservas ? '(Con reservas)' : '(Sin reservas)'}
                      </span>
                    </span>
                  </div>
                );
              })()}
            </div>

            {targetConcurso?.descripcion && (
              <p className="text-xs sm:text-sm text-slate-400 mt-2">{targetConcurso.descripcion}</p>
            )}
          </div>

          {(searchTerm || selectedEstado !== 'todos' || selectedRegion !== 'todas') && (
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedEstado('todos');
                setSelectedRegion('todas');
              }}
              className="self-start md:self-auto flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 bg-sky-950/40 px-3 py-1.5 rounded-xl border border-sky-800/60 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restablecer Filtros
            </button>
          )}
        </div>

        <StatCounters
          projectorMode={projectorMode}
          customStats={concursoStats}
          customTipoId={targetConcurso?.tipo_id}
          showCupoBar={false}
        />

        {/* Barra de Filtros y Búsqueda */}
        <div
          className={`p-3 sm:p-4 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-md space-y-3 ${
            projectorMode ? 'bg-slate-900/60 py-2.5' : ''
          }`}
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3 items-center">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar orden, biblioteca, localidad o B.P..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`w-full bg-slate-950 border border-slate-700 rounded-xl pl-10 pr-9 text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 ${
                  projectorMode ? 'py-3 text-base' : 'py-2.5 text-sm'
                }`}
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="md:col-span-4">
              <select
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                className={`w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 text-slate-200 focus:outline-none focus:border-sky-500 ${
                  projectorMode ? 'py-3 text-base' : 'py-2.5 text-sm'
                }`}
              >
                <option value="todas">
                  Todas las Regiones Educativas ({regionesDisponibles.length - 1})
                </option>
                {regionesDisponibles
                  .filter((r) => r !== 'todas')
                  .map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center justify-end gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setViewMode('table')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'table' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Tabla
              </button>
              <button
                onClick={() => setViewMode('cards')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'cards' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Tarjetas
              </button>
            </div>
          </div>

          {!projectorMode && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none">
              <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider flex items-center gap-1 mr-1">
                <Filter className="w-3.5 h-3.5" /> Estado:
              </span>
              {[
                { id: 'todos', label: 'Todos', icon: Layers },
                { id: 'disponible', label: 'Disponibles', icon: CheckCircle2, color: 'text-emerald-400' },
                ...(reglas.etapas.length > 1
                  ? reglas.etapas.map((et) => ({
                      id: et.id,
                      label: et.shortLabel,
                      icon: getTipoIcon(et.id),
                      color:
                        et.color === 'purple'
                          ? 'text-purple-400'
                          : et.color === 'rose'
                          ? 'text-rose-400'
                          : 'text-sky-400'
                    }))
                  : [{ id: 'asignada', label: 'Adjudicadas', icon: TipoIcon, color: 'text-sky-400' }]),
                ...(reglas.anyEtapaPermiteReservas
                  ? [{ id: 'reservada', label: 'Con Reserva', icon: UserCheck, color: 'text-rose-400' }]
                  : []),
                { id: 'no_habilitada', label: 'No Habilitadas', icon: Ban, color: 'text-slate-400' }
              ].map((btn) => {
                const Icon = btn.icon;
                const active = selectedEstado === btn.id;
                return (
                  <button
                    key={btn.id}
                    onClick={() => setSelectedEstado(btn.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap border ${
                      active
                        ? 'bg-sky-600 text-white border-sky-400 shadow-md'
                        : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300 border-slate-700/80'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-white' : btn.color || 'text-slate-400'}`} />
                    {btn.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <span>
            Mostrando <strong className="text-white font-mono">{filteredCargos.length}</strong> de{' '}
            <strong className="text-white font-mono">{cargos.length}</strong> vacantes
          </span>
          {projectorMode && (
            <span className="text-amber-400 font-semibold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              Vista optimizada de alto contraste
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 space-y-3">
            <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
            <p className="font-semibold text-sm">Cargando pizarra oficial del concurso...</p>
          </div>
        ) : filteredCargos.length === 0 ? (
          <div className="text-center py-16 bg-slate-900/50 rounded-2xl border border-slate-800 p-8 space-y-3">
            <Search className="w-10 h-10 text-slate-600 mx-auto" />
            <h3 className="text-lg font-bold text-white">No se encontraron vacantes</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              No hay cargos que coincidan con los criterios seleccionados.
            </p>
          </div>
        ) : viewMode === 'cards' ? (
          <div
            className={`grid gap-4 ${
              projectorMode ? 'grid-cols-1 lg:grid-cols-2 gap-5' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {filteredCargos.map((cargo) => (
              <CargoCard
                key={cargo.id || cargo.orden}
                cargo={cargo}
                projectorMode={projectorMode}
                isRecentlyUpdated={cargo.id === lastUpdatedId || cargo.orden === lastUpdateNotice?.orden}
                onSelect={(c) => setSelectedCargo(c)}
                onShowMap={(c) => setMapCargo(c)}
              />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-xl">
            <table className={`w-full text-left ${projectorMode ? 'text-sm' : 'text-xs'}`}>
              <thead className="bg-slate-800 text-slate-300 font-bold uppercase tracking-wider text-[11px] border-b border-slate-700">
                <tr>
                  <th className="p-3 w-16 text-center">N°</th>
                  <th className="p-3">Establecimiento / Biblioteca</th>
                  <th className="p-3">B.P.</th>
                  <th className="p-3">Localidad</th>
                  <th className="p-3">Región</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">Etapa</th>
                  <th className="p-3">Titular</th>
                  <th className="p-3">Reserva</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 font-medium">
                {filteredCargos.map((cargo) => {
                  const isRecent = cargo.id === lastUpdatedId || cargo.orden === lastUpdateNotice?.orden;
                  return (
                    <tr
                      key={cargo.id || cargo.orden}
                      onClick={() => setSelectedCargo(cargo)}
                      className={`hover:bg-slate-800/50 transition-colors cursor-pointer ${
                        isRecent ? 'bg-amber-500/10' : ''
                      } ${cargo.estado === 'no_habilitada' ? 'opacity-25 grayscale pointer-events-none' : ''}`}
                    >
                      <td className="p-3 text-center font-mono font-black text-sky-400 whitespace-nowrap">
                        N° {cargo.orden}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-white">{cargo.nombre}</div>
                        <div className="text-[11px] text-slate-400">
                          Cat: {cargo.cat || '1ª'} | Mod: {cargo.mod || 'Pública'} | Zona: {cargo.zona || 'ZU 1'}
                        </div>
                      </td>
                      <td className="p-3 font-mono text-sky-300 whitespace-nowrap">{cargo.bp || '—'}</td>
                      <td className="p-3 font-semibold text-rose-300">{cargo.localidad}</td>
                      <td className="p-3 text-slate-400 truncate max-w-[180px]">{cargo.region}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                            cargo.estado === 'disponible'
                              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50'
                              : cargo.estado === 'asignada'
                              ? 'bg-sky-500 text-slate-950 border-sky-400'
                              : cargo.estado === 'reservada'
                              ? 'bg-rose-600 text-white border-rose-500'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {cargo.estado === 'disponible'
                            ? 'Disponible'
                            : cargo.estado === 'asignada'
                            ? 'Adjudicada'
                            : cargo.estado === 'reservada'
                            ? 'RESERVADA'
                            : 'No Habilitada'}
                        </span>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {cargo.concurso_asignacion ? (() => {
                          const etapaMeta = getEtapaMeta(cargo.concurso_asignacion);
                          const pillClass =
                            etapaMeta.color === 'purple'
                              ? 'bg-purple-950 text-purple-300 border-purple-500/60'
                              : etapaMeta.color === 'rose'
                              ? 'bg-rose-950 text-rose-300 border-rose-500/60'
                              : 'bg-sky-950 text-sky-300 border-sky-500/50';
                          return (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${pillClass}`}>
                              {etapaMeta.shortLabel}
                            </span>
                          );
                        })() : (
                          <span className="text-slate-500 font-mono text-[11px]">—</span>
                        )}
                      </td>
                      <td className="p-3 font-mono text-amber-200 truncate max-w-[160px]">
                        {cargo.titular_nombre || '—'}
                      </td>
                      <td className="p-3 font-mono text-rose-200 truncate max-w-[160px]">
                        {cargo.reserva_nombre || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {showScrollTop && !showLiveBanner && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Volver arriba"
          className="sm:hidden fixed bottom-5 right-4 z-40 p-3 rounded-full bg-sky-600 hover:bg-sky-500 text-white shadow-xl border border-sky-400/50"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      <CargoDetailModal
        cargo={selectedCargo}
        isOpen={Boolean(selectedCargo)}
        onClose={() => setSelectedCargo(null)}
        isAdmin={false}
        onShowMap={(c) => setMapCargo(c)}
      />

      <LibraryMapModal
        cargo={mapCargo}
        isOpen={Boolean(mapCargo)}
        onClose={() => setMapCargo(null)}
      />
    </div>
  );
}
