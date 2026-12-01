import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase, isSupabaseConfigured, SUPABASE_TABLE } from '../lib/supabase';
import { INITIAL_CARGOS } from '../data/initialData';
import {
  TIPOS_CONCURSO_FALLBACK,
  getReglasForTipo,
  getEtapasForTipo,
  getEtapaMeta,
  normalizeTipoId
} from '../lib/normativeRules';

const CargosContext = createContext(null);

const STORAGE_KEY = 'concursor_cargos_v1';
const HISTORY_KEY = 'concursor_history_v1';
const CONCURSO_ID_STORAGE_KEY = 'concursor_active_concurso_id';
const CONCURSOS_LOCAL_KEY = 'concursor_concursos_v2';
const ASPIRANTES_LOCAL_KEY = 'concursor_aspirantes_v2';
const OPERADORES_LOCAL_KEY = 'concursor_operadores_v2';
const WALL_LOCAL_KEY = 'concursor_admin_wall_v1';
const CUSTOM_COORDS_LOCAL_KEY = 'concursor_custom_coords_v1';
const BROADCAST_CHANNEL_NAME = 'concursor_live_channel';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_LOCAL_CONCURSOS = [
  {
    id: 'local-acto-comun-55-47',
    tipo_id: 'acto_comun',
    titulo: 'Concurso de Traslados N° 55 e Ingreso a la Docencia N° 47',
    anio: 2026,
    estado: 'activo',
    etapa_activa: 'traslado',
    descripcion: 'Cargos Bibliotecarios • Ley 647-E Art. 266 • Junta de Clasificación de Bibliotecas',
    slug: 'traslado-55-ingreso-47-2026',
    cerrado_at: null,
    cerrado_by: null,
    stats_cierre: null,
    created_at: new Date().toISOString()
  }
];

const CARGO_DB_FIELDS = [
  'orden',
  'region',
  'nombre',
  'bp',
  'cat',
  'mod',
  'zona',
  'jornada',
  'localidad',
  'origen',
  'estado',
  'concurso_id',
  'concurso_asignacion',
  'titular_nombre',
  'titular_dni',
  'titular_puntaje',
  'titular_fecha',
  'reserva_nombre',
  'reserva_dni',
  'reserva_puntaje',
  'reserva_fecha',
  'etiqueta_normativa',
  'observaciones',
  'updated_at',
  'updated_by'
];

const sortByOrden = (list) =>
  [...list].sort((a, b) => Number(a.orden) - Number(b.orden));

const toSupabasePayload = (cargo, { includeValidUuid = false } = {}) => {
  const payload = {};
  if (includeValidUuid && typeof cargo.id === 'string' && UUID_REGEX.test(cargo.id)) {
    payload.id = cargo.id;
  }
  for (const field of CARGO_DB_FIELDS) {
    if (cargo[field] !== undefined) {
      payload[field] = cargo[field];
    }
  }
  if (payload.orden !== undefined) {
    payload.orden = Number(payload.orden);
  }
  return payload;
};

export function computeConcursoStats(cargosList = [], _tipoId = 'acto_comun') {
  const total = cargosList.length;
  let disponibles = 0;
  let asignadas = 0;
  let reservadas = 0;
  let noHabilitadas = 0;
  let asignadasTraslado = 0;
  let asignadasIngreso = 0;
  let reservadasIngreso = 0;
  let asignadasTrasladoDirectores = 0;
  let asignadasAscenso = 0;

  for (const c of cargosList) {
    const etapa = c.concurso_asignacion;
    if (c.estado === 'disponible') {
      disponibles++;
    } else if (c.estado === 'asignada') {
      asignadas++;
      if (etapa === 'traslado' || etapa === 'traslado_comun') {
        asignadasTraslado++;
      } else if (etapa === 'ingreso') {
        asignadasIngreso++;
      } else if (etapa === 'traslado_directores') {
        asignadasTrasladoDirectores++;
      } else if (etapa === 'ascenso_jerarquia') {
        asignadasAscenso++;
      }
    } else if (c.estado === 'reservada') {
      reservadas++;
      if (etapa === 'traslado' || etapa === 'traslado_comun') {
        asignadasTraslado++;
      } else {
        asignadasIngreso++;
        reservadasIngreso++;
      }
    } else if (c.estado === 'no_habilitada') {
      noHabilitadas++;
    }
  }

  const habilitadasTotal = total - noHabilitadas;

  // Regla: 50% de los cargos habilitados por CADA región educativa.
  // Cuando no es exacto (impar), se habilita 1 cargo más (Math.ceil).
  const regionMap = {};
  for (const c of cargosList) {
    const reg = c.region || 'Sin Región';
    if (!regionMap[reg]) {
      regionMap[reg] = { habilitadas: 0, asignadasTraslado: 0 };
    }
    if (c.estado !== 'no_habilitada') {
      regionMap[reg].habilitadas++;
    }
    const etapa = c.concurso_asignacion;
    if (
      (c.estado === 'asignada' || c.estado === 'reservada') &&
      (etapa === 'traslado' || etapa === 'traslado_comun')
    ) {
      regionMap[reg].asignadasTraslado++;
    }
  }

  const cupoPorRegion = {};
  let cupoMaximoTraslado = 0;
  for (const [reg, info] of Object.entries(regionMap)) {
    const cupoMax = Math.ceil(info.habilitadas * 0.5);
    cupoMaximoTraslado += cupoMax;
    cupoPorRegion[reg] = {
      habilitadas: info.habilitadas,
      asignadasTraslado: info.asignadasTraslado,
      cupoMaximo: cupoMax,
      cupoRestante: Math.max(0, cupoMax - info.asignadasTraslado),
      alcanzado: info.asignadasTraslado >= cupoMax
    };
  }

  const cupoRestanteTraslado = Math.max(0, cupoMaximoTraslado - asignadasTraslado);
  const isCupoTrasladoAlcanzado = asignadasTraslado >= cupoMaximoTraslado;

  return {
    total,
    disponibles,
    asignadas,
    reservadas,
    noHabilitadas,
    habilitadasTotal,
    cupoMaximoTraslado,
    asignadasTraslado,
    cupoRestanteTraslado,
    isCupoTrasladoAlcanzado,
    cupoPorRegion,
    asignadasIngreso,
    reservadasIngreso,
    asignadasTrasladoDirectores,
    asignadasAscenso
  };
}

export function CargosProvider({ children }) {
  const usingSupabase = isSupabaseConfigured();

  const [tiposConcurso, setTiposConcurso] = useState(TIPOS_CONCURSO_FALLBACK);
  const [concursos, setConcursos] = useState([]);
  const [allCargos, setAllCargos] = useState([]);
  const [aspirantesAll, setAspirantesAll] = useState([]);
  const [operadores, setOperadores] = useState([]);
  const [wallMessages, setWallMessages] = useState([]);
  const [customCoords, setCustomCoords] = useState({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [undoStack, setUndoStack] = useState(() => {
    try {
      const storedHistory = localStorage.getItem(HISTORY_KEY);
      return storedHistory ? JSON.parse(storedHistory) : [];
    } catch {
      return [];
    }
  });
  const [lastUpdatedId, setLastUpdatedId] = useState(null);
  const [lastUpdateNotice, setLastUpdateNotice] = useState(null);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);

  const [sessionUser, setSessionUser] = useState(() => {
    if (isSupabaseConfigured()) return null;
    try {
      const saved = localStorage.getItem('concursor_admin_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [activeConcursoId, setActiveConcursoIdState] = useState(() => {
    try {
      return localStorage.getItem(CONCURSO_ID_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const broadcastRef = useRef(null);
  const allCargosRef = useRef([]);
  const concursosRef = useRef([]);

  useEffect(() => {
    allCargosRef.current = allCargos;
  }, [allCargos]);

  useEffect(() => {
    concursosRef.current = concursos;
  }, [concursos]);

  // Resolver concurso activo completo
  const activeConcursoObj = useMemo(() => {
    if (concursos.length === 0) return null;
    const found = concursos.find((c) => c.id === activeConcursoId);
    if (found) return found;
    return concursos.find((c) => c.estado === 'activo') || concursos[0];
  }, [concursos, activeConcursoId]);

  const resolvedActiveConcursoId = activeConcursoObj?.id || '';

  // Tipo y reglas del concurso activo
  const activeTipoId = activeConcursoObj?.tipo_id || 'acto_comun';
  const etapasActivas = useMemo(() => getEtapasForTipo(activeTipoId), [activeTipoId]);
  const activeEtapa = useMemo(() => {
    const savedEtapa = activeConcursoObj?.etapa_activa;
    if (savedEtapa && etapasActivas.some((e) => e.id === savedEtapa)) {
      return savedEtapa;
    }
    return etapasActivas[0]?.id || 'traslado';
  }, [activeConcursoObj, etapasActivas]);

  const reglasActivas = useMemo(
    () => getReglasForTipo(activeTipoId, tiposConcurso, activeEtapa),
    [activeTipoId, tiposConcurso, activeEtapa]
  );

  // Compatibilidad legacy: devuelve la etapa activa ('traslado' | 'ingreso' | 'traslado_directores' | 'ascenso_jerarquia')
  const activeConcursoLegacy = activeEtapa;

  // Operador actual y permisos
  const operadorActual = useMemo(() => {
    if (!sessionUser) return null;
    if (!usingSupabase) {
      const found = operadores.find(
        (o) => o.email?.toLowerCase() === sessionUser.email?.toLowerCase()
      );
      if (found) return found;
      return {
        id: sessionUser.id || 'local-superadmin',
        user_id: sessionUser.id || 'local-superadmin',
        email: sessionUser.email,
        display_name: sessionUser.email,
        rol: sessionUser.role || 'superadmin',
        concursos_asignados: [],
        activo: true
      };
    }

    const found = operadores.find(
      (o) =>
        o.user_id === sessionUser.id ||
        o.email?.toLowerCase() === sessionUser.email?.toLowerCase()
    );
    if (found) return found;

    // Fallback seguro si el admin autenticado aún no tiene fila en operadores
    return {
      id: sessionUser.id,
      user_id: sessionUser.id,
      email: sessionUser.email,
      display_name: sessionUser.email,
      rol: 'superadmin',
      concursos_asignados: [],
      activo: true
    };
  }, [sessionUser, operadores, usingSupabase]);

  const userRole = operadorActual?.activo === false ? null : operadorActual?.rol || null;
  const isSuperAdmin = userRole === 'superadmin';
  const isAdminOrSuper = userRole === 'superadmin' || userRole === 'admin';

  const canOperateConcurso = useCallback(
    (concursoId) => {
      if (!sessionUser || !operadorActual || operadorActual.activo === false) return false;
      const target = concursosRef.current.find((c) => c.id === concursoId);
      if (target && target.estado === 'cerrado') return false;
      if (userRole === 'superadmin' || userRole === 'admin') return true;
      if (userRole === 'operador') {
        const assigned = operadorActual.concursos_asignados || [];
        return assigned.includes(concursoId);
      }
      return false;
    },
    [sessionUser, operadorActual, userRole]
  );

  // Cambiar concurso activo por ID
  const setActiveConcursoId = useCallback(
    async (newId) => {
      if (!newId) return;
      setActiveConcursoIdState(newId);
      try {
        localStorage.setItem(CONCURSO_ID_STORAGE_KEY, newId);
        if (broadcastRef.current) {
          broadcastRef.current.postMessage({
            type: 'CONCURSO_ID_SWITCH',
            payload: { activeConcursoId: newId }
          });
        }
      } catch (e) {
        console.warn('Error al guardar concurso activo:', e);
      }

      if (usingSupabase && supabase) {
        try {
          await supabase
            .from('concurso_config')
            .upsert(
              { key: 'active_concurso_id', value: newId, updated_at: new Date().toISOString() },
              { onConflict: 'key' }
            );
        } catch (e) {
          console.warn('No se pudo sincronizar active_concurso_id en Supabase:', e);
        }
      }
    },
    [usingSupabase]
  );

  // Cambiar etapa operativa dentro del concurso activo
  const setActiveEtapa = useCallback(
    async (etapaId, concursoIdOverride = null) => {
      const targetId = concursoIdOverride || resolvedActiveConcursoId;
      if (!targetId || !etapaId) return;

      const updatedConcursos = concursosRef.current.map((c) =>
        c.id === targetId ? { ...c, etapa_activa: etapaId } : c
      );
      setConcursos(updatedConcursos);

      if (!usingSupabase) {
        try {
          localStorage.setItem(CONCURSOS_LOCAL_KEY, JSON.stringify(updatedConcursos));
          if (broadcastRef.current) {
            broadcastRef.current.postMessage({
              type: 'CONCURSOS_UPDATE',
              payload: { concursos: updatedConcursos }
            });
          }
        } catch {
          // Ignorar
        }
      } else if (supabase) {
        try {
          await supabase
            .from('concursos')
            .update({ etapa_activa: etapaId })
            .eq('id', targetId);
        } catch (e) {
          console.warn('No se pudo actualizar etapa_activa en Supabase:', e);
        }
      }
    },
    [resolvedActiveConcursoId, usingSupabase]
  );

  // Setter compatible con llamadas legacy ('traslado' | 'ingreso' | UUID)
  const setActiveConcurso = useCallback(
    async (valueOrId) => {
      const byId = concursosRef.current.find((c) => c.id === valueOrId);
      if (byId) {
        return setActiveConcursoId(byId.id);
      }
      // Si coincide con una etapa del concurso activo, cambiar de etapa
      if (etapasActivas.some((e) => e.id === valueOrId)) {
        return setActiveEtapa(valueOrId);
      }
      const normalized = normalizeTipoId(valueOrId);
      const byTipo =
        concursosRef.current.find((c) => c.tipo_id === normalized && c.estado === 'activo') ||
        concursosRef.current.find((c) => c.tipo_id === normalized);
      if (byTipo) {
        return setActiveConcursoId(byTipo.id);
      }
    },
    [setActiveConcursoId, etapasActivas, setActiveEtapa]
  );

  // BroadcastChannel local
  useEffect(() => {
    try {
      broadcastRef.current = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastRef.current.onmessage = (event) => {
        const { type, payload } = event.data || {};
        if (type === 'CARGOS_UPDATE') {
          setAllCargos(payload.cargos);
          setLastUpdatedId(payload.updatedId);
          setLastUpdateNotice(payload.notice);
        } else if (type === 'CARGOS_BATCH') {
          setAllCargos(payload.cargos);
        } else if (type === 'CONCURSO_ID_SWITCH' && payload?.activeConcursoId) {
          setActiveConcursoIdState(payload.activeConcursoId);
        } else if (type === 'CONCURSOS_UPDATE' && payload?.concursos) {
          setConcursos(payload.concursos);
        } else if (type === 'ASPIRANTES_UPDATE' && payload?.aspirantes) {
          setAspirantesAll(payload.aspirantes);
        } else if (type === 'OPERADORES_UPDATE' && payload?.operadores) {
          setOperadores(payload.operadores);
        } else if (type === 'WALL_UPDATE' && Array.isArray(payload?.messages)) {
          setWallMessages(payload.messages);
        } else if (type === 'COORDS_UPDATE' && payload?.coords) {
          setCustomCoords(payload.coords);
        }
      };
    } catch (e) {
      console.warn('BroadcastChannel aviso:', e);
    }

    return () => {
      if (broadcastRef.current) {
        broadcastRef.current.close();
      }
    };
  }, []);

  // Carga inicial + Realtime
  useEffect(() => {
    let subscription = null;

    function cargarDatosLocales() {
      try {
        const storedConcursos = localStorage.getItem(CONCURSOS_LOCAL_KEY);
        const parsedConcursos = storedConcursos
          ? JSON.parse(storedConcursos)
          : DEFAULT_LOCAL_CONCURSOS;
        if (!storedConcursos) {
          localStorage.setItem(CONCURSOS_LOCAL_KEY, JSON.stringify(DEFAULT_LOCAL_CONCURSOS));
        }
        setConcursos(parsedConcursos);

        const defaultConcursoId = parsedConcursos[0]?.id || 'local-traslado-55';
        const storedCargos = localStorage.getItem(STORAGE_KEY);
        if (storedCargos) {
          const parsed = JSON.parse(storedCargos).map((c) => ({
            ...c,
            concurso_id: c.concurso_id || defaultConcursoId
          }));
          setAllCargos(sortByOrden(parsed));
        } else {
          const seeded = INITIAL_CARGOS.map((c) => ({
            ...c,
            concurso_id: defaultConcursoId
          }));
          setAllCargos(sortByOrden(seeded));
          localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        }

        const storedAsp = localStorage.getItem(ASPIRANTES_LOCAL_KEY);
        if (storedAsp) setAspirantesAll(JSON.parse(storedAsp));

        const storedOps = localStorage.getItem(OPERADORES_LOCAL_KEY);
        if (storedOps) setOperadores(JSON.parse(storedOps));

        const storedWall = localStorage.getItem(WALL_LOCAL_KEY);
        if (storedWall) setWallMessages(JSON.parse(storedWall));

        const storedCoords = localStorage.getItem(CUSTOM_COORDS_LOCAL_KEY);
        if (storedCoords) setCustomCoords(JSON.parse(storedCoords));

        setIsRealtimeConnected(true);
      } catch (e) {
        console.warn('Acceso a localStorage:', e);
        setConcursos(DEFAULT_LOCAL_CONCURSOS);
        setAllCargos(INITIAL_CARGOS);
      }
    }

    function handleSupabaseCargoChange(payload) {
      const { eventType, new: newRecord, old: oldRecord } = payload;
      setAllCargos((prev) => {
        let updatedList;
        if (eventType === 'INSERT') {
          updatedList = [
            ...prev.filter((c) => c.id !== newRecord.id),
            newRecord
          ];
        } else if (eventType === 'UPDATE') {
          updatedList = prev.map((c) => (c.id === newRecord.id ? newRecord : c));
        } else if (eventType === 'DELETE') {
          updatedList = prev.filter((c) => c.id !== oldRecord.id);
        } else {
          updatedList = prev;
        }
        return sortByOrden(updatedList);
      });

      if (newRecord?.id) {
        const prevCargo = allCargosRef.current.find((c) => c.id === newRecord.id);
        const isAdjudicacionNueva =
          (newRecord.estado === 'asignada' || newRecord.estado === 'reservada') &&
          (!prevCargo ||
            prevCargo.estado === 'disponible' ||
            prevCargo.estado === 'no_habilitada' ||
            (prevCargo.estado === 'asignada' && newRecord.estado === 'reservada'));

        setLastUpdatedId(newRecord.id);
        if (isAdjudicacionNueva) {
          setLastUpdateNotice({
            orden: newRecord.orden,
            nombre: newRecord.nombre,
            estado: newRecord.estado,
            titular_nombre: newRecord.titular_nombre || '',
            reserva_nombre: newRecord.reserva_nombre || '',
            concurso_id: newRecord.concurso_id,
            timestamp: Date.now()
          });
        }
      }
    }

    async function initData() {
      setLoading(true);
      setError(null);

      if (usingSupabase && supabase) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const currentUser = sessionData?.session?.user || null;
          setSessionUser(currentUser);

          // 1. Tipos de concurso
          const { data: tiposData } = await supabase
            .from('tipos_concurso')
            .select('*')
            .eq('activo', true);
          if (tiposData && tiposData.length > 0) {
            setTiposConcurso(tiposData);
          }

          // 2. Concursos
          const { data: concursosData } = await supabase
            .from('concursos')
            .select('*')
            .order('created_at', { ascending: false });
          if (concursosData && concursosData.length > 0) {
            setConcursos(concursosData);
          } else {
            setConcursos([]);
          }

          // 3. Cargos
          const { data: cargosData, error: sbError } = await supabase
            .from(SUPABASE_TABLE)
            .select('*')
            .order('orden', { ascending: true });

          if (sbError) {
            console.error('Error al consultar Supabase:', sbError);
            setError(sbError.message);
            cargarDatosLocales();
          } else {
            setAllCargos(sortByOrden(cargosData || []));
            setIsRealtimeConnected(true);
          }

          // 4. Config activa + Muro de comunicaciones
          try {
            const { data: cfgRows } = await supabase
              .from('concurso_config')
              .select('key, value')
              .in('key', ['active_concurso_id', 'admin_wall_messages', 'custom_biblioteca_coords']);
            if (cfgRows) {
              for (const row of cfgRows) {
                if (row.key === 'active_concurso_id' && row.value) {
                  setActiveConcursoIdState(row.value);
                  localStorage.setItem(CONCURSO_ID_STORAGE_KEY, row.value);
                } else if (row.key === 'admin_wall_messages' && row.value) {
                  try {
                    const parsedWall = JSON.parse(row.value);
                    if (Array.isArray(parsedWall)) setWallMessages(parsedWall);
                  } catch {
                    // Ignorar JSON inválido
                  }
                } else if (row.key === 'custom_biblioteca_coords' && row.value) {
                  try {
                    const parsedCoords = JSON.parse(row.value);
                    if (parsedCoords && typeof parsedCoords === 'object') {
                      setCustomCoords(parsedCoords);
                      localStorage.setItem(CUSTOM_COORDS_LOCAL_KEY, row.value);
                    }
                  } catch {
                    // Ignorar JSON inválido
                  }
                }
              }
            }
          } catch {
            // Ignorar si no existe
          }

          // 5. Operadores y Aspirantes (si está autenticado)
          if (currentUser) {
            const [{ data: opsData }, { data: aspData }] = await Promise.all([
              supabase.from('operadores').select('*').order('created_at', { ascending: true }),
              supabase.from('aspirantes').select('*').order('apellido_nombres', { ascending: true })
            ]);
            if (opsData) setOperadores(opsData);
            if (aspData) setAspirantesAll(aspData);
          }

          // 6. Realtime
          subscription = supabase
            .channel('concursor-v2-realtime')
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: SUPABASE_TABLE },
              handleSupabaseCargoChange
            )
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: 'concursos' },
              (payload) => {
                const { eventType, new: newRec, old: oldRec } = payload;
                setConcursos((prev) => {
                  if (eventType === 'INSERT') return [newRec, ...prev.filter((c) => c.id !== newRec.id)];
                  if (eventType === 'UPDATE') return prev.map((c) => (c.id === newRec.id ? newRec : c));
                  if (eventType === 'DELETE') return prev.filter((c) => c.id !== oldRec.id);
                  return prev;
                });
              }
            )
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: 'concurso_config' },
              (payload) => {
                if (payload.new?.key === 'active_concurso_id' && payload.new?.value) {
                  setActiveConcursoIdState(payload.new.value);
                  try {
                    localStorage.setItem(CONCURSO_ID_STORAGE_KEY, payload.new.value);
                  } catch {
                    // Ignorar
                  }
                } else if (payload.new?.key === 'admin_wall_messages' && payload.new?.value) {
                  try {
                    const parsedWall = JSON.parse(payload.new.value);
                    if (Array.isArray(parsedWall)) setWallMessages(parsedWall);
                  } catch {
                    // Ignorar
                  }
                } else if (payload.new?.key === 'custom_biblioteca_coords' && payload.new?.value) {
                  try {
                    const parsedCoords = JSON.parse(payload.new.value);
                    if (parsedCoords && typeof parsedCoords === 'object') {
                      setCustomCoords(parsedCoords);
                      localStorage.setItem(CUSTOM_COORDS_LOCAL_KEY, payload.new.value);
                    }
                  } catch {
                    // Ignorar
                  }
                }
              }
            )
            .subscribe((status) => {
              setIsRealtimeConnected(status === 'SUBSCRIBED');
            });
        } catch (err) {
          console.error('Fallo Supabase, usando local:', err);
          setError(err.message);
          cargarDatosLocales();
        }
      } else {
        cargarDatosLocales();
      }

      setLoading(false);
    }

    initData();

    if (usingSupabase && supabase) {
      const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, session) => {
        const user = session?.user || null;
        setSessionUser(user);
        if (user) {
          const [{ data: opsData }, { data: aspData }] = await Promise.all([
            supabase.from('operadores').select('*').order('created_at', { ascending: true }),
            supabase.from('aspirantes').select('*').order('apellido_nombres', { ascending: true })
          ]);
          if (opsData) setOperadores(opsData);
          if (aspData) setAspirantesAll(aspData);
        } else {
          setOperadores([]);
          setAspirantesAll([]);
        }
      });

      return () => {
        if (subscription) supabase.removeChannel(subscription);
        if (authListener?.subscription) authListener.subscription.unsubscribe();
      };
    }
  }, [usingSupabase]);

  // Helper para obtener cargos de un concurso dado.
  // NOTA: El fallback "cargos sin concurso_id van al primer concurso" fue eliminado
  // porque mezclaba datos demo con cargos reales de otros concursos.
  // Si un concurso no tiene cargos importados aún, devuelve [] limpio.
  const getCargosByConcurso = useCallback(
    (concursoId) => {
      if (!concursoId) return allCargos;
      return allCargos.filter((c) => c.concurso_id === concursoId);
    },
    [allCargos]
  );

  // Cargos del concurso activo actual
  const cargos = useMemo(
    () => getCargosByConcurso(resolvedActiveConcursoId),
    [getCargosByConcurso, resolvedActiveConcursoId]
  );

  // Helper estricto: aspirantes de un concurso específico (y etapa si corresponde)
  const getAspirantesByConcurso = useCallback(
    (concursoId, etapa = null) => {
      if (!concursoId) return [];
      return aspirantesAll.filter(
        (a) =>
          a.concurso_id === concursoId &&
          (!a.etapa || !etapa || a.etapa === etapa)
      );
    },
    [aspirantesAll]
  );

  // Aspirantes del concurso activo actual (filtrados por etapa si tienen etapa asignada)
  const aspirantes = useMemo(
    () => getAspirantesByConcurso(resolvedActiveConcursoId, activeEtapa),
    [getAspirantesByConcurso, resolvedActiveConcursoId, activeEtapa]
  );

  const getStatsForConcurso = useCallback(
    (concursoId, tipoId) => {
      const list = getCargosByConcurso(concursoId);
      return computeConcursoStats(list, tipoId);
    },
    [getCargosByConcurso]
  );

  const stats = useMemo(
    () => computeConcursoStats(cargos, activeTipoId),
    [cargos, activeTipoId]
  );

  // Persistencia local
  const persistirLocalCargos = (nuevosCargos, updatedCargoId = null, notice = null) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nuevosCargos));
      if (broadcastRef.current) {
        broadcastRef.current.postMessage({
          type: 'CARGOS_UPDATE',
          payload: { cargos: nuevosCargos, updatedId: updatedCargoId, notice }
        });
      }
    } catch (e) {
      console.warn('Error localStorage cargos:', e);
    }
  };

  const logHistorialSupabase = useCallback(
    async (previousState, savedRow) => {
      if (!usingSupabase || !supabase || !savedRow?.id || !UUID_REGEX.test(savedRow.id)) return;
      try {
        await supabase.from('historial_cambios').insert({
          cargo_id: savedRow.id,
          concurso_id: savedRow.concurso_id || null,
          orden: savedRow.orden,
          estado_anterior: previousState.estado,
          estado_nuevo: savedRow.estado,
          datos_anteriores: previousState,
          datos_nuevos: savedRow,
          usuario: sessionUser?.email || 'admin'
        });
      } catch (err) {
        console.warn('Aviso al registrar historial:', err);
      }
    },
    [usingSupabase, sessionUser]
  );

  // Actualizar cargo
  const updateCargo = useCallback(
    async (cargoId, updateData, options = {}) => {
      const current = allCargosRef.current.find((c) => c.id === cargoId);
      if (!current) return false;

      const targetConcursoId = current.concurso_id || resolvedActiveConcursoId;
      const concursoObj = concursosRef.current.find((c) => c.id === targetConcursoId);
      if (concursoObj?.estado === 'cerrado') {
        setError('Este concurso está cerrado. No se permiten modificaciones.');
        return false;
      }

      const previousState = { ...current };
      const previousOrden = Number(previousState.orden);
      const targetOrden = updateData.orden !== undefined ? Number(updateData.orden) : previousOrden;

      if (!Number.isInteger(targetOrden) || targetOrden < 1) {
        setError('El número de orden debe ser un entero mayor o igual a 1.');
        return false;
      }

      const ordenChanged = targetOrden !== previousOrden;
      const conflictingCargo = ordenChanged
        ? allCargosRef.current.find(
            (c) =>
              c.id !== cargoId &&
              (c.concurso_id || resolvedActiveConcursoId) === targetConcursoId &&
              Number(c.orden) === targetOrden
          )
        : null;

      if (conflictingCargo && !options.swapOrdenWithConflict) {
        setError(
          `El N° de orden ${targetOrden} ya está asignado a "${conflictingCargo.nombre}". Activá el intercambio para reasignarlo.`
        );
        return false;
      }

      let targetConcursoAsignacion =
        updateData.concurso_asignacion !== undefined
          ? updateData.concurso_asignacion
          : previousState.concurso_asignacion;

      const targetEstado = updateData.estado !== undefined ? updateData.estado : previousState.estado;

      if (targetEstado === 'disponible') {
        targetConcursoAsignacion = null;
      } else if ((targetEstado === 'asignada' || targetEstado === 'reservada') && !targetConcursoAsignacion) {
        targetConcursoAsignacion = activeEtapa;
      }

      // Validar reservas según la etapa de asignación del cargo
      const etapaMeta = getEtapaMeta(targetConcursoAsignacion || activeEtapa);
      if (targetEstado === 'reservada' && !etapaMeta.permiteReservas) {
        setError(`La etapa "${etapaMeta.label}" no admite reservas.`);
        return false;
      }

      const nowIso = new Date().toISOString();
      const updatedBy = sessionUser?.email || previousState.updated_by || '';

      const mergedCargo = {
        ...previousState,
        ...updateData,
        orden: targetOrden,
        concurso_id: targetConcursoId || previousState.concurso_id || null,
        concurso_asignacion: targetConcursoAsignacion,
        updated_at: nowIso,
        updated_by: updatedBy
      };

      const swappedConflictCargo = conflictingCargo
        ? {
            ...conflictingCargo,
            orden: previousOrden,
            updated_at: nowIso,
            updated_by: updatedBy
          }
        : null;

      const undoItem = {
        id: `undo-${Date.now()}`,
        cargoId,
        concursoId: targetConcursoId,
        orden: targetOrden,
        cargoNombre: previousState.nombre,
        previousData: previousState,
        newData: mergedCargo,
        timestamp: Date.now(),
        description: ordenChanged
          ? `Orden ${previousOrden} ➔ ${targetOrden} (${mergedCargo.nombre})`
          : `Orden ${targetOrden}: ${previousState.estado} ➔ ${mergedCargo.estado}`
      };

      const newUndoStack = [undoItem, ...undoStack.slice(0, 49)];
      setUndoStack(newUndoStack);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(newUndoStack));
      } catch {
        // Ignorar
      }

      const { silent = false } = options;
      const shouldNotify =
        !silent &&
        (mergedCargo.estado === 'asignada' || mergedCargo.estado === 'reservada');

      const noticePayload = shouldNotify
        ? {
            orden: targetOrden,
            nombre: mergedCargo.nombre,
            estado: mergedCargo.estado,
            titular_nombre: mergedCargo.titular_nombre || '',
            reserva_nombre: mergedCargo.reserva_nombre || '',
            concurso_id: targetConcursoId,
            timestamp: Date.now()
          }
        : null;

      setAllCargos((prev) => {
        const updated = sortByOrden(
          prev.map((c) => {
            if (c.id === cargoId) return mergedCargo;
            if (swappedConflictCargo && c.id === swappedConflictCargo.id) return swappedConflictCargo;
            return c;
          })
        );
        if (!usingSupabase) {
          persistirLocalCargos(updated, cargoId, noticePayload);
        }
        return updated;
      });

      setLastUpdatedId(cargoId);
      if (noticePayload) {
        setLastUpdateNotice(noticePayload);
      }

      if (usingSupabase && supabase) {
        try {
          if (swappedConflictCargo) {
            const tempOrden = -Math.abs(Math.floor(Date.now() % 100000000) + previousOrden);
            const { error: step1Err } = await supabase
              .from(SUPABASE_TABLE)
              .update({ orden: tempOrden })
              .eq('id', cargoId);
            if (step1Err) throw step1Err;

            const { data: savedConflictRow, error: step2Err } = await supabase
              .from(SUPABASE_TABLE)
              .update({ orden: previousOrden, updated_at: nowIso, updated_by: updatedBy })
              .eq('id', swappedConflictCargo.id)
              .select()
              .single();
            if (step2Err) {
              await supabase.from(SUPABASE_TABLE).update({ orden: previousOrden }).eq('id', cargoId);
              throw step2Err;
            }

            const dbPayload = toSupabasePayload(mergedCargo);
            const { data: savedRow, error: step3Err } = await supabase
              .from(SUPABASE_TABLE)
              .update(dbPayload)
              .eq('id', cargoId)
              .select()
              .single();
            if (step3Err) throw step3Err;

            setAllCargos((prev) =>
              sortByOrden(
                prev.map((c) => {
                  if (savedRow && c.id === cargoId) return savedRow;
                  if (savedConflictRow && c.id === swappedConflictCargo.id) return savedConflictRow;
                  return c;
                })
              )
            );
            if (savedRow) {
              setLastUpdatedId(savedRow.id);
              await logHistorialSupabase(previousState, savedRow);
            }
          } else {
            const dbPayload = toSupabasePayload(mergedCargo);
            const query = supabase.from(SUPABASE_TABLE).update(dbPayload);
            const { data: savedRow, error: sbErr } = await (
              UUID_REGEX.test(String(cargoId))
                ? query.eq('id', cargoId)
                : query.eq('orden', previousOrden)
            )
              .select()
              .single();

            if (sbErr) {
              console.error('Error al actualizar cargo en Supabase:', sbErr);
              setError(sbErr.message);
              setAllCargos((prev) =>
                sortByOrden(prev.map((c) => (c.id === cargoId ? previousState : c)))
              );
              return false;
            }

            if (savedRow) {
              setAllCargos((prev) =>
                sortByOrden(prev.map((c) => (c.id === cargoId || c.id === savedRow.id ? savedRow : c)))
              );
              setLastUpdatedId(savedRow.id);
              await logHistorialSupabase(previousState, savedRow);
            }
          }
        } catch (err) {
          console.error('Fallo de red Supabase:', err);
          setError(err.message);
          setAllCargos((prev) =>
            sortByOrden(
              prev.map((c) => {
                if (c.id === cargoId) return previousState;
                if (conflictingCargo && c.id === conflictingCargo.id) return conflictingCargo;
                return c;
              })
            )
          );
          return false;
        }
      }

      return true;
    },
    [
      undoStack,
      usingSupabase,
      sessionUser,
      logHistorialSupabase,
      resolvedActiveConcursoId,
      activeTipoId,
      activeConcursoLegacy,
      tiposConcurso
    ]
  );

  const undoLastAction = useCallback(async () => {
    if (undoStack.length === 0) return false;
    const [lastAction, ...remainingStack] = undoStack;
    const { cargoId, previousData, orden } = lastAction;

    setUndoStack(remainingStack);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(remainingStack));
    } catch {
      // Ignorar
    }

    setAllCargos((prev) => {
      const restored = prev.map((c) =>
        c.id === cargoId || (Number(c.orden) === Number(orden) && c.concurso_id === previousData.concurso_id)
          ? previousData
          : c
      );
      if (!usingSupabase) {
        persistirLocalCargos(restored, cargoId, {
          orden,
          nombre: previousData.nombre,
          estado: previousData.estado,
          restored: true,
          timestamp: Date.now()
        });
      }
      return restored;
    });

    setLastUpdatedId(cargoId);
    setLastUpdateNotice({
      orden,
      nombre: previousData.nombre,
      estado: previousData.estado,
      restored: true,
      timestamp: Date.now()
    });

    if (usingSupabase && supabase) {
      try {
        const dbPayload = toSupabasePayload({
          ...previousData,
          updated_at: new Date().toISOString(),
          updated_by: sessionUser?.email || previousData.updated_by || ''
        });
        const query = supabase.from(SUPABASE_TABLE).update(dbPayload);
        const { data: savedRow, error: sbErr } = await (
          UUID_REGEX.test(String(cargoId))
            ? query.eq('id', cargoId)
            : query.eq('orden', Number(orden))
        )
          .select()
          .single();

        if (!sbErr && savedRow) {
          setAllCargos((prev) =>
            prev.map((c) => (c.id === cargoId || c.id === savedRow.id ? savedRow : c))
          );
          setLastUpdatedId(savedRow.id);
        }
      } catch (err) {
        console.error('Error revertir Supabase:', err);
        setError(err.message);
      }
    }

    return lastAction;
  }, [undoStack, usingSupabase, sessionUser]);

  // Guardar lote de cargos para un concurso específico.
  // mode 'replace' (default): reemplaza TODOS los cargos existentes del concurso destino.
  // mode 'merge': acumula sobre los existentes (útil para agregar cargos sueltos).
  const batchSaveCargos = useCallback(
    async (newCargosList, targetConcursoId = null, { mode = 'replace' } = {}) => {
      const concursoDestId = targetConcursoId || resolvedActiveConcursoId;
      const concursoObj = concursosRef.current.find((c) => c.id === concursoDestId);
      if (concursoObj?.estado === 'cerrado') {
        setError('No se pueden cargar cargos en un concurso cerrado.');
        return false;
      }

      const withConcurso = sortByOrden(
        newCargosList.map((c) => ({
          ...c,
          concurso_id: concursoDestId || c.concurso_id || null,
          updated_at: new Date().toISOString(),
          updated_by: sessionUser?.email || c.updated_by || ''
        }))
      );

      if (usingSupabase && supabase) {
        try {
          if (mode === 'replace') {
            // Eliminar cargos previos del concurso en Supabase antes de insertar
            const { error: delErr } = await supabase
              .from(SUPABASE_TABLE)
              .delete()
              .eq('concurso_id', concursoDestId);
            if (delErr) {
              console.warn('No se pudo limpiar cargos previos en Supabase:', delErr);
            } else {
              setAllCargos((prev) => prev.filter((c) => c.concurso_id !== concursoDestId));
            }
          }
          const dbRows = withConcurso.map((c) => toSupabasePayload(c));
          const { data: savedRows, error: sbErr } = await supabase
            .from(SUPABASE_TABLE)
            .insert(dbRows)
            .select();

          if (sbErr) {
            console.error('Fallo batch Supabase:', sbErr);
            setError(
              sbErr.message.includes('cargos_orden_key')
                ? 'Conflicto de N° de orden global en Supabase. Ejecutá supabase/migration_v2_orden_unique.sql para permitir numeración independiente por concurso.'
                : sbErr.message
            );
            return false;
          }

          if (savedRows) {
            setAllCargos((prev) => sortByOrden([...prev, ...savedRows]));
          }
        } catch (err) {
          console.error('Fallo batch Supabase:', err);
          setError(err.message);
          return false;
        }
      } else {
        setAllCargos((prev) => {
          // En modo 'replace' eliminamos todos los cargos previos del concurso destino
          // (incluye los que tengan concurso_id null que hayan sido heredados por ese id)
          const others = prev.filter((c) => c.concurso_id !== concursoDestId);
          const merged = sortByOrden([...others, ...withConcurso]);
          persistirLocalCargos(merged);
          return merged;
        });
      }

      return true;
    },
    [usingSupabase, sessionUser, resolvedActiveConcursoId]
  );

  // Crear nuevo concurso
  const createConcurso = useCallback(
    async ({ tipo_id, titulo, anio, estado = 'activo', descripcion = '' }) => {
      const cleanTitulo = (titulo || '').trim();
      if (!cleanTitulo) throw new Error('El título del concurso es obligatorio');
      const primeraEtapa = getEtapasForTipo(tipo_id)[0]?.id || null;

      if (usingSupabase && supabase) {
        const { data, error: insErr } = await supabase
          .from('concursos')
          .insert({
            tipo_id,
            titulo: cleanTitulo,
            anio: Number(anio) || new Date().getFullYear(),
            estado,
            etapa_activa: primeraEtapa,
            descripcion: descripcion.trim(),
            created_by: sessionUser?.email || ''
          })
          .select()
          .single();

        if (insErr) throw insErr;
        setConcursos((prev) => [data, ...prev]);
        if (estado === 'activo') {
          await setActiveConcursoId(data.id);
        }
        return data;
      } else {
        const slugBase = cleanTitulo
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        const newConcurso = {
          id: `local-${Date.now()}`,
          tipo_id,
          titulo: cleanTitulo,
          anio: Number(anio) || new Date().getFullYear(),
          estado,
          etapa_activa: primeraEtapa,
          descripcion: descripcion.trim(),
          slug: `${slugBase}-${anio || new Date().getFullYear()}`,
          cerrado_at: null,
          cerrado_by: null,
          stats_cierre: null,
          created_at: new Date().toISOString(),
          created_by: sessionUser?.email || 'local'
        };
        const updated = [newConcurso, ...concursosRef.current];
        setConcursos(updated);
        localStorage.setItem(CONCURSOS_LOCAL_KEY, JSON.stringify(updated));
        if (broadcastRef.current) {
          broadcastRef.current.postMessage({
            type: 'CONCURSOS_UPDATE',
            payload: { concursos: updated }
          });
        }
        if (estado === 'activo') {
          await setActiveConcursoId(newConcurso.id);
        }
        return newConcurso;
      }
    },
    [usingSupabase, sessionUser, setActiveConcursoId]
  );

  // Cerrar concurso (inhabilita modificaciones y guarda snapshot)
  const cerrarConcurso = useCallback(
    async (concursoId) => {
      const usuario = sessionUser?.email || 'admin';
      if (usingSupabase && supabase) {
        const { data, error: rpcErr } = await supabase.rpc('cerrar_concurso', {
          p_concurso_id: concursoId,
          p_usuario: usuario
        });
        if (rpcErr) throw rpcErr;

        // Refrescar el concurso actualizado
        const { data: refreshed } = await supabase
          .from('concursos')
          .select('*')
          .eq('id', concursoId)
          .single();
        if (refreshed) {
          setConcursos((prev) => prev.map((c) => (c.id === concursoId ? refreshed : c)));
        }
        return data;
      } else {
        const list = getCargosByConcurso(concursoId);
        const snap = computeConcursoStats(list);
        const nowIso = new Date().toISOString();
        const updated = concursosRef.current.map((c) =>
          c.id === concursoId
            ? {
                ...c,
                estado: 'cerrado',
                cerrado_at: nowIso,
                cerrado_by: usuario,
                stats_cierre: { ...snap, cerrado_at: nowIso, cerrado_por: usuario }
              }
            : c
        );
        setConcursos(updated);
        localStorage.setItem(CONCURSOS_LOCAL_KEY, JSON.stringify(updated));
        if (broadcastRef.current) {
          broadcastRef.current.postMessage({
            type: 'CONCURSOS_UPDATE',
            payload: { concursos: updated }
          });
        }
        return { success: true, stats: snap };
      }
    },
    [usingSupabase, sessionUser, getCargosByConcurso]
  );

  // Reabrir concurso cerrado (ej. por normativa modificatoria posterior al cierre)
  const reabrirConcurso = useCallback(
    async (concursoId) => {
      if (!concursoId) return false;
      if (usingSupabase && supabase) {
        const { data: refreshed, error: updErr } = await supabase
          .from('concursos')
          .update({ estado: 'activo', cerrado_at: null, cerrado_by: null })
          .eq('id', concursoId)
          .select()
          .single();
        if (updErr) throw updErr;

        if (refreshed) {
          setConcursos((prev) => prev.map((c) => (c.id === concursoId ? refreshed : c)));
        }
        return true;
      } else {
        const updated = concursosRef.current.map((c) =>
          c.id === concursoId
            ? {
                ...c,
                estado: 'activo',
                cerrado_at: null,
                cerrado_by: null
              }
            : c
        );
        setConcursos(updated);
        localStorage.setItem(CONCURSOS_LOCAL_KEY, JSON.stringify(updated));
        if (broadcastRef.current) {
          broadcastRef.current.postMessage({
            type: 'CONCURSOS_UPDATE',
            payload: { concursos: updated }
          });
        }
        return true;
      }
    },
    [usingSupabase]
  );

  // Eliminar concurso y TODOS sus datos asociados (solo Superadmin)
  const deleteConcurso = useCallback(
    async (concursoId) => {
      if (!concursoId) return false;
      if (!isSuperAdmin) {
        throw new Error('Solo un Superadmin puede eliminar un concurso y sus datos.');
      }

      if (usingSupabase && supabase) {
        // 1. Limpiar historial del concurso (best-effort)
        await supabase.from('historial_cambios').delete().eq('concurso_id', concursoId);
        // 2. Eliminar cargos del concurso
        const { error: cargosErr } = await supabase
          .from(SUPABASE_TABLE)
          .delete()
          .eq('concurso_id', concursoId);
        if (cargosErr) throw cargosErr;
        // 3. Eliminar aspirantes del concurso
        await supabase.from('aspirantes').delete().eq('concurso_id', concursoId);
        // 4. Eliminar el concurso
        const { error: concErr } = await supabase
          .from('concursos')
          .delete()
          .eq('id', concursoId);
        if (concErr) throw concErr;
      }

      const remainingConcursos = concursosRef.current.filter((c) => c.id !== concursoId);
      setConcursos(remainingConcursos);

      setAllCargos((prev) => {
        const nextCargos = prev.filter((c) => c.concurso_id !== concursoId);
        if (!usingSupabase) {
          persistirLocalCargos(nextCargos);
        }
        return nextCargos;
      });

      setAspirantesAll((prev) => {
        const nextAsp = prev.filter((a) => a.concurso_id !== concursoId);
        if (!usingSupabase) {
          localStorage.setItem(ASPIRANTES_LOCAL_KEY, JSON.stringify(nextAsp));
          if (broadcastRef.current) {
            broadcastRef.current.postMessage({
              type: 'ASPIRANTES_UPDATE',
              payload: { aspirantes: nextAsp }
            });
          }
        }
        return nextAsp;
      });

      setUndoStack((prev) => {
        const nextUndo = prev.filter((u) => u.concursoId !== concursoId);
        try {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(nextUndo));
        } catch {
          // Ignorar
        }
        return nextUndo;
      });

      if (!usingSupabase) {
        localStorage.setItem(CONCURSOS_LOCAL_KEY, JSON.stringify(remainingConcursos));
        if (broadcastRef.current) {
          broadcastRef.current.postMessage({
            type: 'CONCURSOS_UPDATE',
            payload: { concursos: remainingConcursos }
          });
        }
      }

      if (resolvedActiveConcursoId === concursoId) {
        const nextActive = remainingConcursos[0]?.id || '';
        await setActiveConcursoId(nextActive);
      }

      return true;
    },
    [usingSupabase, isSuperAdmin, resolvedActiveConcursoId, setActiveConcursoId]
  );

  // Importar aspirantes (CSV/TXT) para un concurso y etapa opcional
  const importAspirantes = useCallback(
    async (concursoId, lista, etapa = null) => {
      if (!concursoId || !Array.isArray(lista) || lista.length === 0) return 0;

      const cleanRows = lista.map((item) => ({
        concurso_id: concursoId,
        etapa: etapa || null,
        apellido_nombres: String(item.apellido_nombres || '').trim(),
        dni: String(item.dni || '').replace(/\D/g, ''),
        created_by: sessionUser?.email || ''
      }));

      if (usingSupabase && supabase) {
        const { data, error: aspErr } = await supabase
          .from('aspirantes')
          .insert(cleanRows)
          .select();
        if (aspErr) throw aspErr;

        if (data) {
          setAspirantesAll((prev) => {
            const existingKeys = new Set(data.map((d) => `${d.concurso_id}:${d.etapa || ''}:${d.dni}`));
            const filtered = prev.filter((p) => !existingKeys.has(`${p.concurso_id}:${p.etapa || ''}:${p.dni}`));
            return [...filtered, ...data].sort((a, b) =>
              a.apellido_nombres.localeCompare(b.apellido_nombres)
            );
          });
        }
        return data?.length || cleanRows.length;
      } else {
        const withIds = cleanRows.map((r, idx) => ({
          ...r,
          id: `asp-${Date.now()}-${idx}`,
          created_at: new Date().toISOString()
        }));
        setAspirantesAll((prev) => {
          const newKeys = new Set(withIds.map((d) => `${d.concurso_id}:${d.etapa || ''}:${d.dni}`));
          const kept = prev.filter((p) => !newKeys.has(`${p.concurso_id}:${p.etapa || ''}:${p.dni}`));
          const merged = [...kept, ...withIds].sort((a, b) =>
            a.apellido_nombres.localeCompare(b.apellido_nombres)
          );
          localStorage.setItem(ASPIRANTES_LOCAL_KEY, JSON.stringify(merged));
          if (broadcastRef.current) {
            broadcastRef.current.postMessage({
              type: 'ASPIRANTES_UPDATE',
              payload: { aspirantes: merged }
            });
          }
          return merged;
        });
        return withIds.length;
      }
    },
    [usingSupabase, sessionUser]
  );

  const clearAspirantes = useCallback(
    async (concursoId) => {
      if (!concursoId) return;
      if (usingSupabase && supabase) {
        const { error: delErr } = await supabase
          .from('aspirantes')
          .delete()
          .eq('concurso_id', concursoId);
        if (delErr) throw delErr;
        setAspirantesAll((prev) => prev.filter((a) => a.concurso_id !== concursoId));
      } else {
        setAspirantesAll((prev) => {
          const next = prev.filter((a) => a.concurso_id !== concursoId);
          localStorage.setItem(ASPIRANTES_LOCAL_KEY, JSON.stringify(next));
          return next;
        });
      }
    },
    [usingSupabase]
  );

  // Gestión de operadores (superadmin)
  const createOperador = useCallback(
    async ({ email, display_name, rol = 'operador', concursos_asignados = [], password = '' }) => {
      const cleanEmail = (email || '').trim().toLowerCase();
      if (!cleanEmail) throw new Error('El email es obligatorio');

      if (usingSupabase && supabase) {
        let userId = null;
        if (password && password.length >= 6) {
          const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: { data: { full_name: display_name || cleanEmail } }
          });
          if (signUpErr) throw signUpErr;
          userId = signUpData?.user?.id || null;
        }
        if (!userId) {
          userId = crypto.randomUUID();
        }

        const { data, error: opErr } = await supabase
          .from('operadores')
          .insert({
            user_id: userId,
            email: cleanEmail,
            display_name: (display_name || cleanEmail).trim(),
            rol,
            concursos_asignados,
            activo: true,
            created_by: sessionUser?.email || ''
          })
          .select()
          .single();

        if (opErr) throw opErr;
        setOperadores((prev) => [...prev, data]);
        return data;
      } else {
        const newOp = {
          id: `op-${Date.now()}`,
          user_id: `op-user-${Date.now()}`,
          email: cleanEmail,
          display_name: (display_name || cleanEmail).trim(),
          rol,
          concursos_asignados,
          activo: true,
          created_at: new Date().toISOString(),
          created_by: sessionUser?.email || 'local'
        };
        setOperadores((prev) => {
          const next = [...prev, newOp];
          localStorage.setItem(OPERADORES_LOCAL_KEY, JSON.stringify(next));
          return next;
        });
        return newOp;
      }
    },
    [usingSupabase, sessionUser]
  );

  const updateOperador = useCallback(
    async (operadorId, updates) => {
      if (usingSupabase && supabase) {
        const { data, error: updErr } = await supabase
          .from('operadores')
          .update(updates)
          .eq('id', operadorId)
          .select()
          .single();
        if (updErr) throw updErr;
        setOperadores((prev) => prev.map((o) => (o.id === operadorId ? data : o)));
        return data;
      } else {
        setOperadores((prev) => {
          const next = prev.map((o) => (o.id === operadorId ? { ...o, ...updates } : o));
          localStorage.setItem(OPERADORES_LOCAL_KEY, JSON.stringify(next));
          return next;
        });
      }
    },
    [usingSupabase]
  );

  const resetToOfficial = useCallback(async () => {
    setUndoStack([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // Ignorar
    }

    if (!usingSupabase) {
      const defaultId = concursosRef.current[0]?.id || 'local-traslado-55';
      const seeded = INITIAL_CARGOS.map((c) => ({ ...c, concurso_id: defaultId }));
      setAllCargos(seeded);
      persistirLocalCargos(seeded);
    }
    return true;
  }, [usingSupabase]);

  const loginAdmin = async (email, password) => {
    if (usingSupabase && supabase) {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      if (authErr) throw authErr;
      setSessionUser(data.user);
      return data.user;
    } else {
      if (email && password) {
        const storedOps = JSON.parse(localStorage.getItem(OPERADORES_LOCAL_KEY) || '[]');
        const matchedOp = storedOps.find(
          (o) => o.email?.toLowerCase() === email.trim().toLowerCase()
        );
        const mockUser = {
          email: email.trim(),
          id: matchedOp?.user_id || 'admin-local-session',
          role: matchedOp?.rol || 'superadmin'
        };
        setSessionUser(mockUser);
        try {
          localStorage.setItem('concursor_admin_session', JSON.stringify(mockUser));
        } catch {
          // Ignorar
        }
        return mockUser;
      }
      throw new Error('Email y contraseña requeridos');
    }
  };

  const logoutAdmin = async () => {
    if (usingSupabase && supabase) {
      await supabase.auth.signOut();
    }
    setSessionUser(null);
    try {
      localStorage.removeItem('concursor_admin_session');
    } catch {
      // Ignorar
    }
  };

  // Muro de comunicaciones del admin para operadores
  const saveWallMessages = useCallback(
    async (nextMessages) => {
      setWallMessages(nextMessages);
      try {
        localStorage.setItem(WALL_LOCAL_KEY, JSON.stringify(nextMessages));
        if (broadcastRef.current) {
          broadcastRef.current.postMessage({
            type: 'WALL_UPDATE',
            payload: { messages: nextMessages }
          });
        }
      } catch {
        // Ignorar
      }
      if (usingSupabase && supabase) {
        try {
          await supabase
            .from('concurso_config')
            .upsert(
              {
                key: 'admin_wall_messages',
                value: JSON.stringify(nextMessages),
                updated_at: new Date().toISOString()
              },
              { onConflict: 'key' }
            );
        } catch (err) {
          console.warn('Error guardando muro en Supabase:', err);
        }
      }
    },
    [usingSupabase]
  );

  const postWallMessage = useCallback(
    async (texto) => {
      const clean = (texto || '').trim();
      if (!clean) return;
      const newMsg = {
        id: `wall-${Date.now()}`,
        texto: clean,
        autor: operadorActual?.display_name || sessionUser?.email || 'Admin',
        created_at: new Date().toISOString()
      };
      const next = [newMsg, ...wallMessages].slice(0, 30);
      await saveWallMessages(next);
    },
    [wallMessages, operadorActual, sessionUser, saveWallMessages]
  );

  const deleteWallMessage = useCallback(
    async (id) => {
      const next = wallMessages.filter((m) => m.id !== id);
      await saveWallMessages(next);
    },
    [wallMessages, saveWallMessages]
  );

  const persistCustomCoords = useCallback(
    async (nextMap) => {
      setCustomCoords(nextMap);
      try {
        localStorage.setItem(CUSTOM_COORDS_LOCAL_KEY, JSON.stringify(nextMap));
        if (broadcastRef.current) {
          broadcastRef.current.postMessage({
            type: 'COORDS_UPDATE',
            payload: { coords: nextMap }
          });
        }
      } catch {
        // Ignorar
      }
      if (usingSupabase && supabase) {
        const { error: cfgErr } = await supabase
          .from('concurso_config')
          .upsert(
            {
              key: 'custom_biblioteca_coords',
              value: JSON.stringify(nextMap),
              updated_at: new Date().toISOString()
            },
            { onConflict: 'key' }
          );
        if (cfgErr) throw cfgErr;
      }
    },
    [usingSupabase]
  );

  const saveCustomCoord = useCallback(
    async (coordKey, { lat, lng, direccion = '' }) => {
      if (!coordKey) return;
      const parsedLat = Number(lat);
      const parsedLng = Number(lng);
      if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
        throw new Error('Latitud o longitud inválida.');
      }
      const nextMap = {
        ...customCoords,
        [coordKey]: {
          lat: parsedLat,
          lng: parsedLng,
          direccion: String(direccion || '').trim(),
          updated_at: new Date().toISOString(),
          updated_by: sessionUser?.email || ''
        }
      };
      await persistCustomCoords(nextMap);
    },
    [customCoords, sessionUser, persistCustomCoords]
  );

  const removeCustomCoord = useCallback(
    async (coordKey) => {
      if (!coordKey || !customCoords[coordKey]) return;
      const nextMap = { ...customCoords };
      delete nextMap[coordKey];
      await persistCustomCoords(nextMap);
    },
    [customCoords, persistCustomCoords]
  );

  const value = {
    // Tipos y concursos
    tiposConcurso,
    concursos,
    activeConcursoId: resolvedActiveConcursoId,
    setActiveConcursoId,
    activeConcursoObj,
    etapasActivas,
    activeEtapa,
    setActiveEtapa,
    reglasActivas,
    // Compatibilidad legacy
    activeConcurso: activeConcursoLegacy,
    setActiveConcurso,
    // Cargos
    allCargos,
    cargos,
    getCargosByConcurso,
    getStatsForConcurso,
    loading,
    error,
    setError,
    stats,
    undoStack,
    lastUpdatedId,
    lastUpdateNotice,
    isRealtimeConnected,
    usingSupabase,
    // Auth y Roles
    sessionUser,
    operadores,
    operadorActual,
    userRole,
    isSuperAdmin,
    isAdminOrSuper,
    canOperateConcurso,
    // Acciones
    createConcurso,
    cerrarConcurso,
    reabrirConcurso,
    deleteConcurso,
    createOperador,
    updateOperador,
    aspirantes,
    aspirantesAll,
    getAspirantesByConcurso,
    importAspirantes,
    clearAspirantes,
    wallMessages,
    postWallMessage,
    deleteWallMessage,
    customCoords,
    saveCustomCoord,
    removeCustomCoord,
    updateCargo,
    undoLastAction,
    batchSaveCargos,
    resetToOfficial,
    loginAdmin,
    logoutAdmin
  };

  return <CargosContext.Provider value={value}>{children}</CargosContext.Provider>;
}

export function useCargos() {
  const context = useContext(CargosContext);
  if (!context) {
    throw new Error('useCargos debe ser usado dentro de un CargosProvider');
  }
  return context;
}
