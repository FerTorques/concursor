/**
 * Motor de Reglas Normativas para el Concurso Docente / Bibliotecario
 * Ley 647-E Art. 266 - Provincia del Chaco
 */

export const TIPOS_CONCURSO_FALLBACK = [
  {
    id: 'acto_comun',
    label: 'Traslado Común e Ingreso a la Docencia',
    shortLabel: 'Traslado + Ingreso Común',
    permite_reservas: true,
    tiene_cupo_porcentaje: true,
    cupo_porcentaje: 50,
    color: 'sky',
    icono: 'arrow-right-left',
    descripcion: 'Acto unificado sobre una sola lista de cargos: 1° Traslado Común (hasta 50%, sin reservas) y luego Ingreso a la Docencia (vacantes restantes, con reservas).',
    activo: true
  },
  {
    id: 'acto_jerarquico',
    label: 'Traslado de Directores Titulares y Ascenso de Jerarquía',
    shortLabel: 'Traslado Directores + Ascenso',
    permite_reservas: false,
    tiene_cupo_porcentaje: false,
    cupo_porcentaje: null,
    color: 'amber',
    icono: 'trending-up',
    descripcion: 'Acto unificado sobre una sola lista de cargos: 1° Traslado de Directores Titulares y luego Ascenso de Jerarquía (vacantes restantes).',
    activo: true
  },
  {
    id: 'traslado_comun',
    label: 'Solo Concurso de Traslado Común',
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
    label: 'Solo Concurso de Ingreso a la Docencia',
    shortLabel: 'Ingreso a la Docencia',
    permite_reservas: true,
    tiene_cupo_porcentaje: false,
    cupo_porcentaje: null,
    color: 'purple',
    icono: 'graduation-cap',
    descripcion: 'Admite reservas de 2° aspirante sobre cargos adjudicados en esta etapa.',
    activo: true
  },
  {
    id: 'traslado_directores',
    label: 'Solo Concurso de Traslado de Directores Titulares',
    shortLabel: 'Traslado de Directores',
    permite_reservas: false,
    tiene_cupo_porcentaje: false,
    cupo_porcentaje: null,
    color: 'rose',
    icono: 'briefcase',
    descripcion: 'Traslado exclusivo para directores con carácter titular.',
    activo: true
  },
  {
    id: 'ascenso_jerarquia',
    label: 'Solo Concurso de Ascenso de Jerarquía',
    shortLabel: 'Ascenso de Jerarquía',
    permite_reservas: false,
    tiene_cupo_porcentaje: false,
    cupo_porcentaje: null,
    color: 'purple',
    icono: 'trending-up',
    descripcion: 'Concurso para ascenso en la escala jerárquica docente.',
    activo: true
  }
];

/**
 * Normaliza un tipo_id legacy
 */
export function normalizeTipoId(tipoId) {
  if (tipoId === 'traslado') return 'traslado_comun';
  return tipoId || 'acto_comun';
}

/**
 * Devuelve las etapas operativas que componen un concurso según su tipo_id.
 * Los actos combinados ('acto_comun', 'acto_jerarquico') tienen 2 etapas sobre la misma lista de cargos.
 */
export function getEtapasForTipo(tipoId) {
  const normalized = normalizeTipoId(tipoId);
  if (normalized === 'acto_comun') {
    return [
      {
        id: 'traslado',
        label: 'Concurso de Traslado Común',
        shortLabel: 'Traslado Común',
        subtitle: 'Hasta 50% de vacantes • Sin reservas',
        permiteReservas: false,
        tieneCupoPorcentaje: true,
        cupoPorcentaje: 50,
        color: 'sky'
      },
      {
        id: 'ingreso',
        label: 'Concurso de Ingreso a la Docencia',
        shortLabel: 'Ingreso a la Docencia',
        subtitle: 'Vacantes restantes • Con reservas de ingreso',
        permiteReservas: true,
        tieneCupoPorcentaje: false,
        cupoPorcentaje: null,
        color: 'purple'
      }
    ];
  }

  if (normalized === 'acto_jerarquico') {
    return [
      {
        id: 'traslado_directores',
        label: 'Concurso de Traslado de Directores Titulares',
        shortLabel: 'Traslado Directores',
        subtitle: '1° Etapa • Directores Titulares',
        permiteReservas: false,
        tieneCupoPorcentaje: false,
        cupoPorcentaje: null,
        color: 'rose'
      },
      {
        id: 'ascenso_jerarquia',
        label: 'Concurso de Ascenso de Jerarquía',
        shortLabel: 'Ascenso de Jerarquía',
        subtitle: '2° Etapa • Vacantes restantes',
        permiteReservas: false,
        tieneCupoPorcentaje: false,
        cupoPorcentaje: null,
        color: 'purple'
      }
    ];
  }

  // Tipos individuales (1 sola etapa)
  const meta = getTipoConcursoMeta(normalized);
  const etapaId = normalized === 'traslado_comun' ? 'traslado' : normalized;
  return [
    {
      id: etapaId,
      label: meta.label,
      shortLabel: meta.shortLabel || meta.label,
      subtitle: meta.permite_reservas ? 'Admite reservas' : 'Sin reservas',
      permiteReservas: Boolean(meta.permite_reservas),
      tieneCupoPorcentaje: Boolean(meta.tiene_cupo_porcentaje),
      cupoPorcentaje: meta.cupo_porcentaje ? Number(meta.cupo_porcentaje) : null,
      color: meta.color || 'sky'
    }
  ];
}

export function getEtapaMeta(etapaId) {
  switch (etapaId) {
    case 'traslado':
    case 'traslado_comun':
      return { id: 'traslado', label: 'Traslado Común', shortLabel: 'Traslado', color: 'sky', permiteReservas: false };
    case 'ingreso':
      return { id: 'ingreso', label: 'Ingreso a la Docencia', shortLabel: 'Ingreso', color: 'purple', permiteReservas: true };
    case 'traslado_directores':
      return { id: 'traslado_directores', label: 'Traslado Directores Titulares', shortLabel: 'Traslado Dir.', color: 'rose', permiteReservas: false };
    case 'ascenso_jerarquia':
      return { id: 'ascenso_jerarquia', label: 'Ascenso de Jerarquía', shortLabel: 'Ascenso', color: 'purple', permiteReservas: false };
    default:
      return { id: etapaId || 'traslado', label: 'Adjudicada', shortLabel: 'Adjudicada', color: 'sky', permiteReservas: false };
  }
}

export function getTipoConcursoMeta(tipoId, tiposList = TIPOS_CONCURSO_FALLBACK) {
  const normalized = normalizeTipoId(tipoId);
  const source = Array.isArray(tiposList) && tiposList.length > 0 ? tiposList : TIPOS_CONCURSO_FALLBACK;
  return (
    source.find((t) => t.id === normalized) ||
    TIPOS_CONCURSO_FALLBACK.find((t) => t.id === normalized) ||
    TIPOS_CONCURSO_FALLBACK[0]
  );
}

export function getReglasForTipo(tipoId, tiposList = TIPOS_CONCURSO_FALLBACK, activeEtapaId = null) {
  const etapas = getEtapasForTipo(tipoId);
  const meta = getTipoConcursoMeta(tipoId, tiposList);
  const currentEtapa = etapas.find((e) => e.id === activeEtapaId) || etapas[0];
  return {
    tipoId: meta.id,
    label: meta.label,
    etapas,
    currentEtapa,
    permiteReservas: currentEtapa ? currentEtapa.permiteReservas : Boolean(meta.permite_reservas),
    anyEtapaPermiteReservas: etapas.some((e) => e.permiteReservas),
    tieneCupoPorcentaje: currentEtapa ? currentEtapa.tieneCupoPorcentaje : Boolean(meta.tiene_cupo_porcentaje),
    cupoPorcentaje: currentEtapa ? currentEtapa.cupoPorcentaje : (meta.cupo_porcentaje ? Number(meta.cupo_porcentaje) : null),
    color: currentEtapa?.color || meta.color || 'sky',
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
      orden: 55,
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
      orden: 204,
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

export function aplicarReglasNormativas(rawCargos) {
  const cargosMap = new Map();
  const logs = [];
  let contExclusiones = 0;
  let contRectificaciones = 0;
  let contInclusiones = 0;

  for (const cargo of rawCargos) {
    cargosMap.set(Number(cargo.orden), {
      ...cargo,
      orden: Number(cargo.orden),
      estado: cargo.estado || 'disponible',
      etiqueta_normativa: cargo.etiqueta_normativa || '',
      observaciones: cargo.observaciones || ''
    });
  }

  for (const exc of REGLAS_NORMATIVAS.EXCLUSIONES_RES_4798) {
    if (cargosMap.has(exc.orden)) {
      const c = cargosMap.get(exc.orden);
      c.estado = 'no_habilitada';
      c.etiqueta_normativa = exc.motivo;
      c.observaciones = `${c.observaciones ? c.observaciones + ' | ' : ''}Desafectada del concurso por RES-2026-4798`;
      contExclusiones++;
      logs.push(`[RES-2026-4798] Cargo orden ${exc.orden} (B.P. ${exc.bp}): Marcado como NO HABILITADA (Desafectada).`);
    } else {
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

  for (const inc of REGLAS_NORMATIVAS.INCLUSIONES_RES_4409) {
    const existePorBp = Array.from(cargosMap.values()).some(
      (c) => c.bp === inc.bp && c.nombre.toLowerCase().includes(inc.nombre.toLowerCase())
    );
    if (!existePorBp) {
      let ordenFinal = inc.orden;
      while (cargosMap.has(ordenFinal)) {
        ordenFinal++;
      }
      cargosMap.set(ordenFinal, {
        ...inc,
        orden: ordenFinal,
        id: `cargo-${ordenFinal}-${Date.now()}`
      });
      contInclusiones++;
      logs.push(`[RES-2026-4409] Nueva vacante incorporada: "${inc.nombre}" (B.P. ${inc.bp}, ${inc.localidad}, ${inc.region}) con orden N° ${ordenFinal}.`);
    }
  }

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
