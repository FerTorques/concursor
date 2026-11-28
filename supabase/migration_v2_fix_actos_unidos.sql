-- =========================================================================
-- CORRECCIÓN V2: UNIR ACTOS DE TRASLADO + INGRESO / ASCENSO EN UNA SOLA LISTA
-- =========================================================================
-- Ejecutar en el SQL Editor de Supabase sobre la base ya migrada a V2.
-- Une:
--   - Traslado Común + Ingreso a la Docencia -> en un solo acto ('acto_comun')
--   - Traslado de Directores + Ascenso de Jerarquía -> tipo 'acto_jerarquico'
-- =========================================================================

BEGIN;

-- 1. Agregar los dos tipos de acto combinado a tipos_concurso
INSERT INTO public.tipos_concurso
  (id, label, permite_reservas, tiene_cupo_porcentaje, cupo_porcentaje, color, icono, descripcion)
VALUES
  (
    'acto_comun',
    'Traslado Común e Ingreso a la Docencia',
    true, true, 50,
    'sky', 'arrow-right-left',
    'Acto unificado sobre la misma lista de vacantes: 1° Traslado Común (hasta 50%, sin reservas) y luego Ingreso a la Docencia (vacantes restantes, con reservas).'
  ),
  (
    'acto_jerarquico',
    'Traslado de Directores Titulares y Ascenso de Jerarquía',
    false, false, NULL,
    'amber', 'trending-up',
    'Acto unificado sobre la misma lista de vacantes: 1° Traslado de Directores Titulares y luego Ascenso de Jerarquía (vacantes restantes).'
  )
ON CONFLICT (id) DO UPDATE SET
  label = EXCLUDED.label,
  permite_reservas = EXCLUDED.permite_reservas,
  tiene_cupo_porcentaje = EXCLUDED.tiene_cupo_porcentaje,
  cupo_porcentaje = EXCLUDED.cupo_porcentaje,
  descripcion = EXCLUDED.descripcion;

-- 2. Agregar columna etapa_activa a concursos (indica qué etapa del acto opera en vivo)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'concursos' AND column_name = 'etapa_activa'
  ) THEN
    ALTER TABLE public.concursos ADD COLUMN etapa_activa TEXT DEFAULT NULL;
  END IF;
END $$;

-- 3. Agregar columna etapa opcional a aspirantes (permite listas separadas por etapa dentro del mismo acto)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'aspirantes' AND column_name = 'etapa'
  ) THEN
    ALTER TABLE public.aspirantes ADD COLUMN etapa TEXT DEFAULT NULL;
  END IF;
END $$;

-- Actualizar índice único de aspirantes para permitir mismo DNI en distintas etapas si corresponde
ALTER TABLE public.aspirantes DROP CONSTRAINT IF EXISTS aspirantes_concurso_id_dni_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_aspirantes_concurso_etapa_dni
  ON public.aspirantes(concurso_id, COALESCE(etapa, ''), dni);

-- 4. Unificar los concursos actuales (N° 55 Traslado + N° 47 Ingreso) en UN SOLO concurso 'acto_comun'
DO $$
DECLARE
  v_traslado_id UUID;
  v_ingreso_id  UUID;
BEGIN
  SELECT id INTO v_traslado_id FROM public.concursos WHERE slug = 'traslado-n55-2026' LIMIT 1;
  SELECT id INTO v_ingreso_id  FROM public.concursos WHERE slug = 'ingreso-n47-2026'  LIMIT 1;

  IF v_traslado_id IS NOT NULL THEN
    -- Convertir traslado-n55-2026 en el acto unificado
    UPDATE public.concursos
    SET
      tipo_id      = 'acto_comun',
      titulo       = 'Concurso de Traslados N° 55 e Ingreso a la Docencia N° 47',
      descripcion  = 'Cargos Bibliotecarios • Ley 647-E Art. 266 • Junta de Clasificación de Bibliotecas',
      etapa_activa = COALESCE(etapa_activa, 'traslado')
    WHERE id = v_traslado_id;

    -- Mover cualquier cargo que hubiera quedado en v_ingreso_id al acto unificado
    IF v_ingreso_id IS NOT NULL THEN
      UPDATE public.cargos
      SET concurso_id = v_traslado_id
      WHERE concurso_id = v_ingreso_id;

      UPDATE public.historial_cambios
      SET concurso_id = v_traslado_id
      WHERE concurso_id = v_ingreso_id;

      UPDATE public.aspirantes
      SET concurso_id = v_traslado_id, etapa = COALESCE(etapa, 'ingreso')
      WHERE concurso_id = v_ingreso_id;

      -- Quitar referencia de operadores si existía
      UPDATE public.operadores
      SET concursos_asignados = array_remove(concursos_asignados, v_ingreso_id);

      -- Eliminar el segundo concurso duplicado
      DELETE FROM public.concursos WHERE id = v_ingreso_id;
    END IF;

    -- Asegurar que todos los cargos sin concurso_id apunten al acto unificado
    UPDATE public.cargos
    SET concurso_id = v_traslado_id
    WHERE concurso_id IS NULL;

    -- Asegurar active_concurso_id en config
    UPDATE public.concurso_config
    SET value = v_traslado_id::TEXT
    WHERE key = 'active_concurso_id';
  END IF;
END $$;

COMMIT;
