/**
 * Motor de Reglas Normativas para el Concurso Docente / Bibliotecario
 * Ley 647-E Art. 266 - Provincia del Chaco
 * 
 * Aplica automáticamente:
 * 1. Exclusión / Desafectación (RES-2026-4798)
 * 2. Inclusión de nuevas vacantes (RES-2026-4409)
 * 3. Rectificación de regiones (RES-2026-4409)
 * 
 * Además define los metadatos y reglas operativas por tipo de concurso.
 */

export const TIPOS_CONCURSO_FALLBACK = [
  {
    id: 'traslado_comun',
    label: 'Concurso de Traslado Común',
    shortLabel: 'Traslado Común',
    permite_reservas: false,
    tiene_cupo_porcentaje: true,
    cupo_porcentaje: 50,
    color: 'sky',
    icono: 'arrow-right-left',
    descripcion: 'Hasta el 50% de las vacantes totales. No admite reservas de 2° aspirante. Ley 647-E.',
    activo: true
  },
  {
    id: 'ingreso',
    label: 'Concurso de Ingreso a la Docencia',
    shortLabel: 'Ingreso a la Docencia',
    permite_reservas: true,
    tiene_cupo_porcentaje: false,
    cupo_porcentaje: null,
    color: 'purple',
    icono: 'graduation-cap',
    descripcion: 'Vacantes restantes después del traslado. Admite reservas de 2° aspirante sobre cargos adjudicados en esta etapa.',
    activo: true
  },
  {
    id: 'ascenso_jerarquia',
    label: 'Concurso de Ascenso de Jerarquía',
    shortLabel: 'Ascenso de Jerarquía',
    permite_reservas: false,
    tiene_cupo_porcentaje: false,
    cupo_porcentaje: null,
    color: 'amber',
    icono: 'trending-up',
    descripcion: 'Concurso para ascenso en la escala jerárquica docente.',
    activo: true
  },
  {
    id: 'traslado_directores',
    label: 'Concurso de Traslado de Directores Titulares',
    shortLabel: 'Traslado de Directores',
    permite_reservas: false,
    tiene_cupo_porcentaje: false,
    cupo_porcentaje: null,
    color: 'rose',
    icono: 'briefcase',
    descripcion: 'Traslado exclusivo para directores con carácter titular.',
    activo: true
  }
];

/**
 * Normaliza un tipo_id legacy ('traslado' -> 'traslado_comun')
 */
export function normalizeTipoId(tipoId) {
  if (tipoId === 'traslado') return 'traslado_comun';
  return tipoId || 'traslado_comun';
}

/**
 * Obtiene la definición completa de un tipo de concurso
 */
export function getTipoConcursoMeta(tipoId, tiposList = TIPOS_CONCURSO_FALLBACK) {
  const normalized = normalizeTipoId(tipoId);
  const source = Array.isArray(tiposList) && tiposList.length > 0 ? tiposList : TIPOS_CONCURSO_FALLBACK;
  return (
    source.find((t) => t.id === normalized) ||
    TIPOS_CONCURSO_FALLBACK.find((t) => t.id === normalized) ||
    TIPOS_CONCURSO_FALLBACK[0]
  );
}

/**
 * Retorna las reglas operativas derivadas del tipo de concurso
 */
export function getReglasForTipo(tipoId, tiposList = TIPOS_CONCURSO_FALLBACK) {
  const meta = getTipoConcursoMeta(tipoId, tiposList);
  return {
    tipoId: meta.id,
    label: meta.label,
    permiteReservas: Boolean(meta.permite_reservas),
    tieneCupoPorcentaje: Boolean(meta.tiene_cupo_porcentaje),
    cupoPorcentaje: meta.cupo_porcentaje ? Number(meta.cupo_porcentaje) : null,
    color: meta.color || 'sky',
    icono: meta.icono || 'arrow-right-left',
    descripcion: meta.descripcion || ''
  };
}

export const REGLAS_NORMATIVAS = {
  EXCLUSIONES_RES_4798: [
    { orden: 140, bp: "453", motivo: "Desafectada por RES-2026-4798" },
    { orden: 144, bp: "499", motivo: "Desafectada por RES-2026-4798" }
  ],
  RECTIFICACIONES_RES_4409: [
    {
      orden: 99,
      localidad: "Campo Largo",
      regionAnterior: "REGION VIII A - Las Breñas",
      regionNueva: "REGION IV A - Pres. Roque Sáenz Peña",
      motivo: "Rectificada por RES-2026-4409"
    },
    {
      orden: 115,
      localidad: "Campo Largo",
      regionAnterior: "REGION VIII A - Las Breñas",
      regionNueva: "REGION IV A - Pres. Roque Sáenz Peña",
      motivo: "Rectificada por RES-2026-4409"
    }
  ],
  INCLUSIONES_RES_4409: [
    {
      id: "inc-res-4409-55",
      orden: 55, // Se le asigna orden o número libre en Región V
      region: "REGION V - Gral. José de San Martín",
      nombre: "Fray Rafael Gobelli",
      bp: "55",
      cat: "3ª",
      mod: "Pública",
      zona: "ZU4",
      jornada: "Simple",
      localidad: "Pampa del Indio",
      origen: "J.O.M. - SRA. ROMERO, ROSA LIDIA - RES. N° 5616/25 - MECCYT",
      estado: "disponible",
      titular_nombre: "",
      titular_dni: "",
      reserva_nombre: "",
      reserva_dni: "",
      etiqueta_normativa: "Incluida por RES-2026-4409",
      observaciones: "Incorporada por rectificación de vacantes normativa RES-2026-4409"
    },
    {
      id: "inc-res-4409-234",
      orden: 204, // Se le asigna orden o número libre en Región X B
      region: "REGION X B - Resistencia",
      nombre: "Evita",
      bp: "234",
      cat: "2ª",
      mod: "Pública",
      zona: "ZU 1",
      jornada: "Simple",
      localidad: "Resistencia",
      origen: "FALLECIMIENTO - SRA. MEDINA, LUISA - RES. N° 4076/26 - MECCYT",
      estado: "disponible",
      titular_nombre: "",
      titular_dni: "",
      reserva_nombre: "",
      reserva_dni: "",
      etiqueta_normativa: "Incluida por RES-2026-4409",
      observaciones: "Incorporada por rectificación de vacantes normativa RES-2026-4409"
    }
  ]
};

/**
 * Aplica las reglas normativas al conjunto de cargos parseados o existentes
 * @param {Array} rawCargos - Lista de cargos extraídos del PDF o cargados
 * @returns {{ cargos: Array, reporte: { exclusiones: number, inclusiones: number, rectificaciones: number, logs: Array } }}
 */
export function aplicarReglasNormativas(rawCargos) {
  const cargosMap = new Map();
  const logs = [];
  let contExclusiones = 0;
  let contRectificaciones = 0;
  let contInclusiones = 0;

  // 1. Cargar cargos base en el mapa indexado por 'orden'
  for (const cargo of rawCargos) {
    cargosMap.set(Number(cargo.orden), {
      ...cargo,
      orden: Number(cargo.orden),
      estado: cargo.estado || 'disponible',
      etiqueta_normativa: cargo.etiqueta_normativa || '',
      observaciones: cargo.observaciones || ''
    });
  }

  // 2. Aplicar Exclusiones / Desafectaciones (RES-2026-4798)
  for (const exc of REGLAS_NORMATIVAS.EXCLUSIONES_RES_4798) {
    if (cargosMap.has(exc.orden)) {
      const c = cargosMap.get(exc.orden);
      c.estado = 'no_habilitada';
      c.etiqueta_normativa = exc.motivo;
      c.observaciones = `${c.observaciones ? c.observaciones + ' | ' : ''}Desafectada del concurso por RES-2026-4798`;
      contExclusiones++;
      logs.push(`[RES-2026-4798] Cargo orden ${exc.orden} (B.P. ${exc.bp}): Marcado como NO HABILITADA (Desafectada).`);
    } else {
      // Si no estaba en el lote pero la norma lo especifica, agregarlo como no_habilitada
      cargosMap.set(exc.orden, {
        id: `cargo-${exc.orden}`,
        orden: exc.orden,
        region: "REGION IX - Misión Nueva Pompeya / El Impenetrable",
        nombre: `B.P. N° ${exc.bp}`,
        bp: exc.bp,
        cat: "3ª",
        mod: "Pública",
        zona: "ZU 4",
        jornada: "Simple",
        localidad: exc.orden === 140 ? "El Sauzalito" : "Miraflores",
        origen: "DESAFECTACIÓN NORMATIVA",
        estado: "no_habilitada",
        titular_nombre: "",
        titular_dni: "",
        reserva_nombre: "",
        reserva_dni: "",
        etiqueta_normativa: exc.motivo,
        observaciones: "Desafectada del concurso por RES-2026-4798"
      });
      contExclusiones++;
      logs.push(`[RES-2026-4798] Cargo orden ${exc.orden} (B.P. ${exc.bp}): Agregado como NO HABILITADA.`);
    }
  }

  // 3. Aplicar Rectificación de Regiones (RES-2026-4409)
  for (const rect of REGLAS_NORMATIVAS.RECTIFICACIONES_RES_4409) {
    if (cargosMap.has(rect.orden)) {
      const c = cargosMap.get(rect.orden);
      const regAnterior = c.region;
      c.region = rect.regionNueva;
      c.etiqueta_normativa = c.etiqueta_normativa ? `${c.etiqueta_normativa} | ${rect.motivo}` : rect.motivo;
      c.observaciones = `${c.observaciones ? c.observaciones + ' | ' : ''}Región corregida de ${regAnterior} a ${rect.regionNueva}`;
      contRectificaciones++;
      logs.push(`[RES-2026-4409] Cargo orden ${rect.orden} (${c.localidad}): Región rectificada a "${rect.regionNueva}".`);
    }
  }

  // 4. Aplicar Inclusión de Nuevas Vacantes (RES-2026-4409)
  for (const inc of REGLAS_NORMATIVAS.INCLUSIONES_RES_4409) {
    // Verificar si ya existe por orden o por nombre/bp
    const existePorBp = Array.from(cargosMap.values()).some(c => c.bp === inc.bp && c.nombre.toLowerCase().includes(inc.nombre.toLowerCase()));
    if (!existePorBp) {
      // Asignar un orden único si ya estuviera ocupado
      let ordenFinal = inc.orden;
      while (cargosMap.has(ordenFinal)) {
        ordenFinal++;
      }
      const nuevoCargo = {
        ...inc,
        orden: ordenFinal,
        id: `cargo-${ordenFinal}-${Date.now()}`
      };
      cargosMap.set(ordenFinal, nuevoCargo);
      contInclusiones++;
      logs.push(`[RES-2026-4409] Nueva vacante incorporada: "${inc.nombre}" (B.P. ${inc.bp}, ${inc.localidad}, ${inc.region}) con orden N° ${ordenFinal}.`);
    }
  }

  // Convertir a lista y ordenar ascendentemente por número de orden
  const cargosOrdenados = Array.from(cargosMap.values()).sort((a, b) => Number(a.orden) - Number(b.orden));

  return {
    cargos: cargosOrdenados,
    reporte: {
      exclusiones: contExclusiones,
      inclusiones: contInclusiones,
      rectificaciones: contRectificaciones,
      logs
    }
  };
}
