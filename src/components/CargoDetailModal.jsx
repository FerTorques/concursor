import React, { useState, useEffect, useMemo } from 'react';
import { useCargos } from '../context/CargosContext';
import { getEtapaMeta } from '../lib/normativeRules';
import { AspiranteAutocomplete } from './AspiranteAutocomplete';
import { 
  X, 
  MapPin, 
  User, 
  UserCheck, 
  Clock, 
  ShieldAlert, 
  Ban, 
  CheckCircle2,
  Save,
  ArrowRightLeft,
  GraduationCap
} from 'lucide-react';

export function CargoDetailModal({ 
  cargo, 
  isOpen, 
  onClose, 
  isAdmin = false,
  onSave,
  onShowMap
}) {
  const { activeEtapa, etapasActivas, cargos, activeConcursoId, getAspirantesByConcurso } = useCargos();
  const [ordenInput, setOrdenInput] = useState('');
  const [swapOrden, setSwapOrden] = useState(true);
  const [estado, setEstado] = useState('disponible');
  const [concursoAsignacion, setConcursoAsignacion] = useState('traslado');
  const [titularNombre, setTitularNombre] = useState('');
  const [titularDni, setTitularDni] = useState('');
  const [reservaNombre, setReservaNombre] = useState('');
  const [reservaDni, setReservaDni] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [silentCorrection, setSilentCorrection] = useState(false);

  // Sincronizar estado local al abrir o cambiar de cargo
  useEffect(() => {
    if (cargo) {
      setOrdenInput(cargo.orden !== undefined && cargo.orden !== null ? String(cargo.orden) : '');
      setSwapOrden(true);
      setEstado(cargo.estado || 'disponible');
      setConcursoAsignacion(cargo.concurso_asignacion || activeEtapa || 'traslado');
      setTitularNombre(cargo.titular_nombre || '');
      setTitularDni(cargo.titular_dni || '');
      setReservaNombre(cargo.reserva_nombre || '');
      setReservaDni(cargo.reserva_dni || '');
      setObservaciones(cargo.observaciones || '');
      setSilentCorrection(cargo.estado === 'asignada' || cargo.estado === 'reservada');
    }
  }, [cargo, activeEtapa]);

  const targetConcursoId = cargo?.concurso_id || activeConcursoId;
  const targetEtapa = concursoAsignacion || activeEtapa;
  const aspirantesDelConcurso = useMemo(
    () => getAspirantesByConcurso(targetConcursoId, targetEtapa),
    [getAspirantesByConcurso, targetConcursoId, targetEtapa]
  );

  if (!isOpen || !cargo) return null;

  const parsedOrden = Number.parseInt(ordenInput, 10);
  const isOrdenValid = Number.isInteger(parsedOrden) && parsedOrden >= 1;
  const ordenChanged = isOrdenValid && parsedOrden !== Number(cargo.orden);
  const conflictingCargo = ordenChanged
    ? cargos.find((c) => c.id !== cargo.id && Number(c.orden) === parsedOrden)
    : null;
  const canSubmitOrden = isOrdenValid && (!conflictingCargo || swapOrden);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmitOrden) return;
    if (onSave) {
      const etapaActualMeta = getEtapaMeta(concursoAsignacion);
      let finalEstado = estado;
      const hasTitular = titularNombre.trim() !== '' || titularDni.trim() !== '';
      const hasReserva = (reservaNombre.trim() || reservaDni.trim()) && etapaActualMeta.permiteReservas;

      if (finalEstado === 'disponible' && (hasTitular || hasReserva)) {
        finalEstado = hasReserva ? 'reservada' : 'asignada';
      } else if (finalEstado === 'asignada' && hasReserva) {
        finalEstado = 'reservada';
      }

      const clearApplicants = finalEstado === 'disponible';
      const sinReservas = !etapaActualMeta.permiteReservas;
      onSave(
        cargo.id,
        {
          orden: parsedOrden,
          estado: finalEstado,
          concurso_asignacion: clearApplicants ? null : concursoAsignacion,
          titular_nombre: clearApplicants
            ? ''
            : (titularNombre.trim() || (finalEstado !== 'no_habilitada' ? 'Aspirante Titular' : '')),
          titular_dni: clearApplicants ? '' : titularDni.trim(),
          reserva_nombre: (clearApplicants || sinReservas) ? '' : reservaNombre.trim(),
          reserva_dni: (clearApplicants || sinReservas) ? '' : reservaDni.trim(),
          observaciones: observaciones.trim()
        },
        {
          swapOrdenWithConflict: Boolean(conflictingCargo && swapOrden),
          silent: silentCorrection || finalEstado === 'disponible' || finalEstado === 'no_habilitada'
        }
      );
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] sm:max-h-[90vh] flex flex-col">
        {/* Cabecera */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-800 bg-slate-800/40">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span className="font-mono font-black text-lg sm:text-xl px-2.5 sm:px-3 py-1 rounded-lg bg-sky-600 text-white flex-shrink-0">
              N° {cargo.orden}
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white line-clamp-1">
                {cargo.nombre}
              </h2>
              <span className="text-xs text-slate-400 font-medium truncate block">
                {cargo.region}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 sm:p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido scrolleable */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5">
          {/* Ficha técnica */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-800/50 rounded-xl border border-slate-800 text-sm">
            <div>
              <span className="text-xs text-slate-400 block font-medium">B.P. N°</span>
              <span className="font-mono font-bold text-sky-400">{cargo.bp || 'S/N'}</span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block font-medium">Categoría</span>
              <span className="font-bold text-white">{cargo.cat || '1ª'}</span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block font-medium">Modalidad</span>
              <span className="font-bold text-white">{cargo.mod || 'Pública'}</span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block font-medium">Zona</span>
              <span className="font-bold text-white">{cargo.zona || 'ZU 1'}</span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block font-medium">Jornada</span>
              <span className="font-bold text-white">{cargo.jornada || 'Simple'}</span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block font-medium">Localidad</span>
              <button
                type="button"
                onClick={() => { if (onShowMap) onShowMap(cargo); }}
                title="Ver ubicación en el mapa"
                className="font-bold text-rose-400 flex items-center gap-1 rounded-md hover:text-rose-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5" />
                {cargo.localidad}
              </button>
            </div>
            <div className="col-span-2">
              <span className="text-xs text-slate-400 block font-medium">Región Educativa</span>
              <span className="font-semibold text-slate-200 text-xs truncate block">{cargo.region}</span>
            </div>
          </div>

          {cargo.origen && (
            <div className="p-3.5 bg-slate-800/30 rounded-xl border border-slate-800/80">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Origen de la Vacante:
              </span>
              <p className="text-sm text-slate-200 italic font-mono">
                {cargo.origen}
              </p>
            </div>
          )}

          {cargo.etiqueta_normativa && (
            <div className={`p-3.5 rounded-xl border flex items-center gap-2.5 ${
              cargo.etiqueta_normativa.includes('Desafectada')
                ? 'bg-rose-950/40 border-rose-800/60 text-rose-200'
                : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
            }`}>
              <ShieldAlert className="w-5 h-5 flex-shrink-0" />
              <div>
                <span className="text-xs font-bold uppercase block">Normativa Aplicada</span>
                <span className="text-sm font-semibold">{cargo.etiqueta_normativa}</span>
              </div>
            </div>
          )}

          {!isAdmin && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border bg-slate-800/30 border-slate-800">
                <span className="text-xs text-slate-400 uppercase tracking-wider font-bold block mb-2">
                  Estado de la vacante:
                </span>
                <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-bold uppercase tracking-wider border ${
                  cargo.estado === 'disponible'
                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50'
                    : cargo.estado === 'asignada'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : cargo.estado === 'reservada'
                    ? 'bg-rose-600 text-white border-rose-500'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}>
                  {cargo.estado === 'disponible' && <CheckCircle2 className="w-4 h-4" />}
                  {cargo.estado === 'asignada' && <Clock className="w-4 h-4" />}
                  {cargo.estado === 'reservada' && <UserCheck className="w-4 h-4" />}
                  {cargo.estado === 'no_habilitada' && <Ban className="w-4 h-4" />}
                  {cargo.estado === 'asignada'
                    ? 'Adjudicada'
                    : cargo.estado === 'reservada' && cargo.concurso_asignacion === 'ingreso'
                    ? 'Adjudicada y reservada'
                    : cargo.estado}
                </span>

                {cargo.concurso_asignacion && (
                  <div className="mt-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-sky-950 text-sky-300 border border-sky-500/50">
                      Adjudicado en: {getEtapaMeta(cargo.concurso_asignacion).label}
                      {getEtapaMeta(cargo.concurso_asignacion).permiteReservas ? ' (Admite reserva)' : ' (Sin reservas)'}
                    </span>
                  </div>
                )}
              </div>

              {(cargo.titular_nombre || cargo.estado === 'asignada' || cargo.estado === 'reservada') && (
                <div className="p-4 rounded-xl border bg-amber-950/20 border-amber-800/40 space-y-3">
                  <div className="flex items-center gap-2 text-amber-300">
                    <User className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider">Aspirante (Titular Adjudicado):</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-xs text-slate-400 block">Nombre Completo</span>
                      <span className="font-mono font-bold text-white">{cargo.titular_nombre || 'Adjudicado'}</span>
                    </div>
                    {cargo.titular_dni && (
                      <div>
                        <span className="text-xs text-slate-400 block">DNI</span>
                        <span className="font-mono text-slate-200">{cargo.titular_dni}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(cargo.reserva_nombre || cargo.estado === 'reservada') && (
                <div className="p-4 rounded-xl border bg-rose-950/20 border-rose-800/40 space-y-3">
                  <div className="flex items-center gap-2 text-rose-300">
                    <UserCheck className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider">Aspirante (Reserva):</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-xs text-slate-400 block">Nombre Completo</span>
                      <span className="font-mono font-bold text-white">{cargo.reserva_nombre || 'En Reserva'}</span>
                    </div>
                    {cargo.reserva_dni && (
                      <div>
                        <span className="text-xs text-slate-400 block">DNI</span>
                        <span className="font-mono text-slate-200">{cargo.reserva_dni}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {isAdmin && (
            <form onSubmit={handleSubmit} className="space-y-4 pt-2">
              {/* Número de Orden */}
              <div className="p-3.5 rounded-xl bg-slate-800/40 border border-slate-700/80 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label htmlFor="cargo-orden-input" className="text-xs font-bold uppercase tracking-wider text-sky-300 block">
                      N° de Orden (Acto Real)
                    </label>
                    <span className="text-[11px] text-slate-400">
                      Podés corregirlo si difiere del listado oficial del acto.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-400 text-sm">N°</span>
                    <input
                      id="cargo-orden-input"
                      type="number"
                      min={1}
                      step={1}
                      value={ordenInput}
                      onChange={(e) => setOrdenInput(e.target.value)}
                      className="w-28 bg-slate-900 border border-slate-600 rounded-lg px-3 py-1.5 font-mono font-black text-base text-white text-center focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {!isOrdenValid && (
                  <p className="text-xs text-rose-400 font-semibold">
                    Ingresá un número de orden válido (entero mayor o igual a 1).
                  </p>
                )}

                {conflictingCargo && (
                  <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 space-y-2">
                    <p>
                      El <strong>N° {parsedOrden}</strong> actualmente pertenece a:{' '}
                      <strong className="text-white">{conflictingCargo.nombre}</strong>
                      {conflictingCargo.localidad ? ` (${conflictingCargo.localidad})` : ''}.
                    </p>
                    <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-amber-300">
                      <input
                        type="checkbox"
                        checked={swapOrden}
                        onChange={(e) => setSwapOrden(e.target.checked)}
                        className="rounded border-amber-500 bg-slate-900 text-amber-500 focus:ring-amber-500"
                      />
                      Intercambiar números (ese cargo pasará al N° {cargo.orden})
                    </label>
                  </div>
                )}
              </div>

              {/* Selector de Etapa / Concurso para esta adjudicación */}
              <div className="space-y-1.5 p-3 rounded-xl bg-slate-800/40 border border-slate-700/80">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
                  Etapa / Concurso de Adjudicación:
                </label>
                <div className={`grid grid-cols-1 ${etapasActivas.length > 1 ? 'sm:grid-cols-2' : ''} gap-2`}>
                  {etapasActivas.map((et) => (
                    <button
                      key={et.id}
                      type="button"
                      onClick={() => {
                        setConcursoAsignacion(et.id);
                        if (!et.permiteReservas && estado === 'reservada') setEstado('asignada');
                      }}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                        concursoAsignacion === et.id
                          ? 'bg-sky-600 text-white border-sky-400 shadow-md ring-2 ring-sky-400/40'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      {et.shortLabel} ({et.permiteReservas ? 'Con reservas' : 'Sin reservas'})
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
                  Cambiar Estado del Cargo:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEstado('disponible');
                      setTitularNombre('');
                      setTitularDni('');
                      setReservaNombre('');
                      setReservaDni('');
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      estado === 'disponible'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md ring-2 ring-emerald-400/50'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    Disponible
                  </button>

                  <button
                    type="button"
                    onClick={() => setEstado('asignada')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      estado === 'asignada'
                        ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-2 ring-amber-400/50'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    Adjudicada
                  </button>

                  <button
                    type="button"
                    disabled={!getEtapaMeta(concursoAsignacion).permiteReservas}
                    onClick={() => setEstado('reservada')}
                    title={!getEtapaMeta(concursoAsignacion).permiteReservas ? 'Esta etapa no admite reservas' : 'Adjudicar 2° aspirante en reserva'}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      !getEtapaMeta(concursoAsignacion).permiteReservas
                        ? 'bg-slate-800/40 text-slate-500 border-slate-800 cursor-not-allowed opacity-50'
                        : estado === 'reservada'
                        ? 'bg-rose-600 text-white border-rose-400 shadow-md ring-2 ring-rose-400/50'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    Reservada (Completa)
                  </button>

                  <button
                    type="button"
                    onClick={() => setEstado('no_habilitada')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      estado === 'no_habilitada'
                        ? 'bg-slate-600 text-white border-slate-400 shadow-md ring-2 ring-slate-400/50'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    No Habilitada
                  </button>
                </div>
                {!getEtapaMeta(concursoAsignacion).permiteReservas && (
                  <p className="text-[11px] text-sky-400 italic">
                    * En {getEtapaMeta(concursoAsignacion).label} no se admiten reservas. El cargo queda cubierto con el titular.
                  </p>
                )}
              </div>

              {/* Titular */}
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-800/30 space-y-3">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block">
                  Aspirante (Titular Adjudicado):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">
                      Nombre y Apellido
                      {aspirantesDelConcurso.length > 0 && (
                        <span className="ml-1.5 text-[10px] text-purple-300 font-semibold">
                          ({aspirantesDelConcurso.length} en padrón)
                        </span>
                      )}
                    </label>
                    <AspiranteAutocomplete
                      value={titularNombre}
                      aspirantes={aspirantesDelConcurso}
                      placeholder="Ej. Gómez, María Laura"
                      accentColor="amber"
                      onChange={(val) => {
                        setTitularNombre(val);
                        if (val.trim() !== '' && estado === 'disponible') {
                          setEstado('asignada');
                        }
                      }}
                      onSelectAspirante={(asp) => {
                        setTitularNombre(asp.apellido_nombres || '');
                        setTitularDni(asp.dni || '');
                        if (estado === 'disponible') {
                          setEstado('asignada');
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">DNI (opcional)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Ej. 28.450.912"
                      value={titularDni}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTitularDni(val);
                        if (val.trim() !== '' && estado === 'disponible') {
                          setEstado('asignada');
                        }
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* Reserva */}
              {concursoAsignacion === 'traslado' ? (
                <div className="p-3.5 rounded-xl border border-sky-800/40 bg-sky-950/20 text-xs text-sky-300 flex items-center gap-2">
                  <Ban className="w-4 h-4 text-sky-400 flex-shrink-0" />
                  <span>
                    <strong>Sin Reserva:</strong> Los cargos adjudicados en <em>Traslado Definitivo</em> están excluidos de reservas de aspirantes (Ley 647-E).
                  </span>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-800/30 space-y-3">
                  <span className="text-xs font-bold text-rose-400 uppercase tracking-wider block">
                    Aspirante (Reserva):
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">
                        Nombre y Apellido
                        {aspirantesDelConcurso.length > 0 && (
                          <span className="ml-1.5 text-[10px] text-purple-300 font-semibold">
                            ({aspirantesDelConcurso.length} en padrón)
                          </span>
                        )}
                      </label>
                      <AspiranteAutocomplete
                        value={reservaNombre}
                        aspirantes={aspirantesDelConcurso}
                        placeholder="Ej. Benítez, Clara Inés"
                        accentColor="rose"
                        onChange={(val) => {
                          setReservaNombre(val);
                          if (val.trim() !== '' && (estado === 'disponible' || estado === 'asignada')) {
                            setEstado('reservada');
                          }
                        }}
                        onSelectAspirante={(asp) => {
                          setReservaNombre(asp.apellido_nombres || '');
                          setReservaDni(asp.dni || '');
                          if (estado === 'disponible' || estado === 'asignada') {
                            setEstado('reservada');
                          }
                        }}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">DNI (opcional)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Ej. 33.204.887"
                        value={reservaDni}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReservaDni(val);
                          if (val.trim() !== '' && (estado === 'disponible' || estado === 'asignada')) {
                            setEstado('reservada');
                          }
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs text-slate-400 block mb-1">Observaciones del Acto</label>
                <input
                  type="text"
                  placeholder="Detalles sobre la adjudicación..."
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-800 bg-slate-950/60 cursor-pointer hover:border-slate-700 transition-colors">
                <input
                  type="checkbox"
                  checked={silentCorrection}
                  onChange={(e) => setSilentCorrection(e.target.checked)}
                  className="mt-0.5 rounded border-slate-600 bg-slate-900 text-amber-500 focus:ring-amber-500"
                />
                <span className="text-xs text-slate-300 leading-relaxed">
                  <strong className="text-white block">Corrección de datos o liberación por error</strong>
                  <span className="text-slate-400">
                    Si está marcado, se guardarán los cambios sin mostrar la notificación push gigante en la pizarra pública.
                  </span>
                </span>
              </label>

              <div className="pt-3 flex justify-end gap-2.5 border-t border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!canSubmitOrden}
                  className={`flex-1 sm:flex-none px-5 py-3 sm:py-2 text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg ${
                    canSubmitOrden
                      ? 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-900/40'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed shadow-none'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  Guardar Cambios
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
