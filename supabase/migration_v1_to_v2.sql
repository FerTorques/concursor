-- =========================================================================
-- MIGRACIÓN V1 → V2: Datos existentes al modelo multi-concurso
-- Sistema de Concursos Docentes — Ministerio de Educación Chaco
-- =========================================================================
-- PREREQUISITO: ejecutar primero schema_v2.sql
-- INSTRUCCIONES:
--   Ejecutar COMPLETO en SQL Editor de Supabase, en una sola operación.
--   El script es idempotente: puede correrse más de una vez sin duplicar datos.
-- =========================================================================

BEGIN;

-- ==========================================================================
-- PASO 1: Crear los dos concursos históricos actuales
--   N° 55 → Traslado Común
--   N° 47 → Ingreso a la Docencia
-- ==========================================================================

-- Insertar Concurso de Traslado N° 55 (si no existe ya)
INSERT INTO public.concursos (tipo_id, titulo, anio, estado, descripcion, slug, created_by)
SELECT
  'traslado_comun',
  'Concurso de Traslados y Reincorporaciones N° 55',
  2026,
  'activo',
  'Concurso de Traslado Definitivo para Cargos Bibliotecarios. Ley 647-E Art. 266.',
  'traslado-n55-2026',
  'migration-v2'
WHERE NOT EXISTS (
  SELECT 1 FROM public.concursos WHERE slug = 'traslado-n55-2026'
);

-- Insertar Concurso de Ingreso N° 47 (si no existe ya)
INSERT INTO public.concursos (tipo_id, titulo, anio, estado, descripcion, slug, created_by)
SELECT
  'ingreso',
  'Concurso de Ingreso a la Docencia N° 47',
  2026,
  'activo',
  'Concurso de Ingreso a la Docencia para Cargos Bibliotecarios. Ley 647-E Art. 266.',
  'ingreso-n47-2026',
  'migration-v2'
WHERE NOT EXISTS (
  SELECT 1 FROM public.concursos WHERE slug = 'ingreso-n47-2026'
);


-- ==========================================================================
-- PASO 2: Asignar concurso_id a los cargos existentes
--   según el valor del campo concurso_asignacion (legacy: 'traslado'/'ingreso')
-- ==========================================================================

-- Cargos adjudicados en Traslado → concurso traslado N° 55
UPDATE public.cargos
SET concurso_id = (
  SELECT id FROM public.concursos WHERE slug = 'traslado-n55-2026' LIMIT 1
)
WHERE concurso_id IS NULL
  AND concurso_asignacion = 'traslado';

-- Cargos adjudicados en Ingreso → concurso ingreso N° 47
UPDATE public.cargos
SET concurso_id = (
  SELECT id FROM public.concursos WHERE slug = 'ingreso-n47-2026' LIMIT 1
)
WHERE concurso_id IS NULL
  AND concurso_asignacion = 'ingreso';

-- Cargos sin asignación (disponibles, no_habilitadas, etc.) →
-- los asignamos al concurso de traslado como "pertenecientes al acto"
-- (son las vacantes del concurso principal)
UPDATE public.cargos
SET concurso_id = (
  SELECT id FROM public.concursos WHERE slug = 'traslado-n55-2026' LIMIT 1
)
WHERE concurso_id IS NULL;


-- ==========================================================================
-- PASO 3: Registrar el superadmin inicial en tabla operadores
--   Reemplazar el email si corresponde.
-- ==========================================================================

-- Solo inserta si el usuario existe en auth.users y no está ya registrado
INSERT INTO public.operadores (user_id, email, display_name, rol, created_by)
SELECT
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'full_name', u.email),
  'superadmin',
  'migration-v2'
FROM auth.users u
WHERE u.email IN (
  -- AJUSTAR: lista de emails de administradores actuales
  'fertorques@gmail.com'
)
  AND NOT EXISTS (
    SELECT 1 FROM public.operadores o WHERE o.user_id = u.id
  );


-- ==========================================================================
-- PASO 4: Actualizar concurso_config con el ID del concurso activo
-- ==========================================================================

-- Guardar el UUID del concurso de traslado como el concurso activo actual
UPDATE public.concurso_config
SET value = (
  SELECT id::TEXT FROM public.concursos WHERE slug = 'traslado-n55-2026' LIMIT 1
)
WHERE key = 'active_concurso_id'
  AND (value IS NULL OR value = '');

-- Mantener también el campo legacy 'active_concurso' para compatibilidad
-- (el frontend lo irá ignorando conforme se actualice el contexto)


-- ==========================================================================
-- PASO 5: Actualizar historial_cambios con concurso_id
-- ==========================================================================

UPDATE public.historial_cambios hc
SET concurso_id = c.concurso_id
FROM public.cargos c
WHERE hc.cargo_id = c.id
  AND hc.concurso_id IS NULL;


-- ==========================================================================
-- PASO 6: Verificación de la migración
-- ==========================================================================

DO $$
DECLARE
  v_sin_concurso   INTEGER;
  v_concursos_ok   INTEGER;
  v_operadores_ok  INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_sin_concurso
  FROM public.cargos WHERE concurso_id IS NULL;

  SELECT COUNT(*) INTO v_concursos_ok
  FROM public.concursos;

  SELECT COUNT(*) INTO v_operadores_ok
  FROM public.operadores;

  RAISE NOTICE '=== VERIFICACIÓN MIGRACIÓN V2 ===';
  RAISE NOTICE 'Concursos creados:         %', v_concursos_ok;
  RAISE NOTICE 'Operadores registrados:    %', v_operadores_ok;
  RAISE NOTICE 'Cargos sin concurso_id:   % (debe ser 0)', v_sin_concurso;

  IF v_sin_concurso > 0 THEN
    RAISE WARNING 'HAY % cargos sin concurso_id. Revisar manualmente.', v_sin_concurso;
  ELSE
    RAISE NOTICE 'OK — Todos los cargos tienen concurso_id asignado.';
  END IF;
END;
$$;

COMMIT;

-- ==========================================================================
-- CONSULTAS DE VERIFICACIÓN (ejecutar por separado para inspeccionar)
-- ==========================================================================

-- Ver resumen de cargos por concurso:
-- SELECT c.titulo, COUNT(ca.id) AS total_cargos,
--        COUNT(ca.id) FILTER (WHERE ca.estado = 'asignada')     AS adjudicadas,
--        COUNT(ca.id) FILTER (WHERE ca.estado = 'disponible')   AS disponibles,
--        COUNT(ca.id) FILTER (WHERE ca.estado = 'reservada')    AS reservadas,
--        COUNT(ca.id) FILTER (WHERE ca.estado = 'no_habilitada') AS no_habilitadas
-- FROM public.concursos c
-- LEFT JOIN public.cargos ca ON ca.concurso_id = c.id
-- GROUP BY c.id, c.titulo
-- ORDER BY c.created_at;

-- Ver operadores registrados:
-- SELECT email, rol, activo FROM public.operadores ORDER BY rol, email;

-- Ver tipos de concurso disponibles:
-- SELECT id, label, permite_reservas, tiene_cupo_porcentaje, cupo_porcentaje FROM public.tipos_concurso;
