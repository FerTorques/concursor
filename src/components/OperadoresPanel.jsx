import React, { useState } from 'react';
import { useCargos } from '../context/CargosContext';
import { Shield, UserPlus, X, Check, AlertCircle, Power } from 'lucide-react';

export function OperadoresPanel({ isOpen, onClose }) {
  const {
    operadores,
    concursos,
    isSuperAdmin,
    createOperador,
    updateOperador,
    usingSupabase
  } = useCargos();

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [rol, setRol] = useState('operador');
  const [selectedConcursos, setSelectedConcursos] = useState([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  if (!isOpen) return null;

  const toggleConcursoSelection = (concursoId) => {
    setSelectedConcursos((prev) =>
      prev.includes(concursoId) ? prev.filter((id) => id !== concursoId) : [...prev, concursoId]
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await createOperador({
        email: email.trim(),
        display_name: displayName.trim() || email.trim(),
        rol,
        concursos_asignados: rol === 'operador' ? selectedConcursos : [],
        password: password.trim()
      });
      setEmail('');
      setDisplayName('');
      setPassword('');
      setSelectedConcursos([]);
      setSuccessMsg('Operador registrado correctamente.');
    } catch (err) {
      setErrorMsg(err?.message || 'Error al registrar operador.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleConcursoOperador = async (op, concursoId) => {
    const current = op.concursos_asignados || [];
    const next = current.includes(concursoId)
      ? current.filter((id) => id !== concursoId)
      : [...current, concursoId];
    await updateOperador(op.id, { concursos_asignados: next });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-3xl bg-slate-900 border border-slate-700 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-800 bg-slate-800/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-base">
                Gestión de Operadores y Roles
              </h3>
              <p className="text-xs text-slate-400">
                Delegá la operación simultánea de concursos sin otorgar permisos de Superadmin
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

        <div className="p-5 overflow-y-auto space-y-6">
          {!isSuperAdmin ? (
            <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-200 text-xs">
              Solo un usuario con rol <strong>Superadmin</strong> puede gestionar operadores.
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {successMsg && (
                <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800 text-emerald-200 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 flex-shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Formulario nuevo operador */}
              <form
                onSubmit={handleCreate}
                className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3"
              >
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4" />
                  Alta de Nuevo Operador / Admin
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="email"
                    required
                    placeholder="Email del operador"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    placeholder="Nombre y Apellido"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                  <select
                    value={rol}
                    onChange={(e) => setRol(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="operador">Operador (solo concursos asignados)</option>
                    <option value="admin">Admin (opera y cierra concursos)</option>
                  </select>
                </div>

                {usingSupabase && (
                  <div>
                    <input
                      type="password"
                      minLength={6}
                      placeholder="Contraseña inicial (mín. 6 caracteres, si el usuario es nuevo en Auth)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                {rol === 'operador' && concursos.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-400 block">
                      Concursos habilitados para este operador:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {concursos.map((c) => {
                        const checked = selectedConcursos.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleConcursoSelection(c.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                              checked
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/60'
                                : 'bg-slate-900 text-slate-400 border-slate-700'
                            }`}
                          >
                            {c.titulo}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50"
                  >
                    {saving ? 'Guardando...' : 'Agregar Operador'}
                  </button>
                </div>
              </form>

              {/* Lista de operadores */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Usuarios Registrados ({operadores.length})
                </h4>
                {operadores.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No hay operadores adicionales registrados aún.
                  </p>
                ) : (
                  operadores.map((op) => (
                    <div
                      key={op.id}
                      className={`p-3.5 rounded-xl border bg-slate-950/60 flex flex-col gap-2 ${
                        op.activo ? 'border-slate-800' : 'border-slate-800/40 opacity-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-bold text-white block">
                            {op.display_name || op.email}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">{op.email}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                              op.rol === 'superadmin'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : op.rol === 'admin'
                                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                                : 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                            }`}
                          >
                            {op.rol}
                          </span>
                          {op.rol !== 'superadmin' && (
                            <button
                              type="button"
                              onClick={() => updateOperador(op.id, { activo: !op.activo })}
                              title={op.activo ? 'Desactivar operador' : 'Reactivar operador'}
                              className={`p-1.5 rounded-lg border text-xs ${
                                op.activo
                                  ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/60'
                                  : 'bg-slate-800 text-slate-400 border-slate-700'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {op.rol === 'operador' && concursos.length > 0 && (
                        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-slate-400 mr-1">Concursos:</span>
                          {concursos.map((c) => {
                            const assigned = (op.concursos_asignados || []).includes(c.id);
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleToggleConcursoOperador(op, c.id)}
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                  assigned
                                    ? 'bg-purple-600/30 text-purple-200 border-purple-500/60'
                                    : 'bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300'
                                }`}
                              >
                                {c.titulo}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
