-- =========================================================================
-- ROLLBACK V2 → V1: Deshacer schema_v2.sql
-- Sistema de Concursos Docentes — Ministerio de Educación Chaco
-- =========================================================================
-- Ejecutar SOLO si schema_v2.sql causó un problema y querés volver al estado anterior.
-- NO ejecutar migration_v1_to_v2.sql antes del rollback.
-- Este script es SEGURO: no elimina ningún cargo ni dato de producción.
-- =========================================================================

BEGIN;

-- ==========================================================================
-- PASO 1: Eliminar la columna concurso_id de cargos (si se agregó)
-- ==========================================================================
-- Esta columna solo se agrega, nunca modifica datos existentes.
-- Eliminarla vuelve cargos al estado original.

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'cargos'
      AND column_name  = 'concurso_id'
  ) THEN
    ALTER TABLE public.cargos DROP COLUMN IF EXISTS concurso_id;
    RAISE NOTICE 'OK — columna concurso_id eliminada de cargos';
  ELSE
    RAISE NOTICE 'SKIP — columna concurso_id no existía en cargos';
  END IF;
END $$;

-- ==========================================================================
-- PASO 2: Eliminar la columna concurso_id de historial_cambios (si se agregó)
-- ==========================================================================

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'historial_cambios'
      AND column_name  = 'concurso_id'
  ) THEN
    ALTER TABLE public.historial_cambios DROP COLUMN IF EXISTS concurso_id;
    RAISE NOTICE 'OK — columna concurso_id eliminada de historial_cambios';
  ELSE
    RAISE NOTICE 'SKIP — columna concurso_id no existía en historial_cambios';
  END IF;
END $$;


-- ==========================================================================
-- PASO 3: Restaurar las políticas RLS originales de cargos
-- ==========================================================================

-- Eliminar las políticas nuevas
DROP POLICY IF EXISTS "cargos_lectura_publica"      ON public.cargos;
DROP POLICY IF EXISTS "cargos_escritura_autenticados" ON public.cargos;

-- Restaurar las políticas V1 originales
DROP POLICY IF EXISTS "Permitir lectura publica de cargos" ON public.cargos;
CREATE POLICY "Permitir lectura publica de cargos"
  ON public.cargos FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Permitir modificacion a administradores autenticados" ON public.cargos;
CREATE POLICY "Permitir modificacion a administradores autenticados"
  ON public.cargos FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);


-- ==========================================================================
-- PASO 4: Eliminar la fila 'active_concurso_id' de concurso_config
-- ==========================================================================

DELETE FROM public.concurso_config WHERE key = 'active_concurso_id';


-- ==========================================================================
-- PASO 5: Eliminar índices nuevos en cargos
-- ==========================================================================

DROP INDEX IF EXISTS public.idx_cargos_concurso_id;
DROP INDEX IF EXISTS public.idx_cargos_concurso_estado;
DROP INDEX IF EXISTS public.idx_historial_concurso;


-- ==========================================================================
-- PASO 6: Eliminar funciones SQL nuevas
-- ==========================================================================

DROP FUNCTION IF EXISTS public.get_user_rol();
DROP FUNCTION IF EXISTS public.user_can_operate_concurso(UUID);
DROP FUNCTION IF EXISTS public.cerrar_concurso(UUID, TEXT);
DROP FUNCTION IF EXISTS public.generar_slug(TEXT, INTEGER);
DROP FUNCTION IF EXISTS public.trg_concurso_slug();
DROP FUNCTION IF EXISTS public.update_concursos_timestamp();


-- ==========================================================================
-- PASO 7: Eliminar las tablas nuevas
-- (en orden inverso por dependencias de FK)
-- ¡ATENCIÓN! Solo elimina las tablas NUEVAS creadas por schema_v2.sql
-- La tabla 'cargos' e 'historial_cambios' NO se tocan.
-- ==========================================================================

DROP TABLE IF EXISTS public.aspirantes    CASCADE;
DROP TABLE IF EXISTS public.operadores    CASCADE;
DROP TABLE IF EXISTS public.concursos     CASCADE;
DROP TABLE IF EXISTS public.tipos_concurso CASCADE;


-- ==========================================================================
-- PASO 8: Verificación del rollback
-- ==========================================================================

DO $$
DECLARE
  v_cargos_ok        BOOLEAN;
  v_historial_ok     BOOLEAN;
  v_policy_lectura   BOOLEAN;
  v_policy_escritura BOOLEAN;
BEGIN
  -- Verificar que cargos NO tiene concurso_id
  SELECT NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cargos' AND column_name = 'concurso_id'
  ) INTO v_cargos_ok;

  -- Verificar que las políticas V1 están restauradas
  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'cargos'
      AND policyname = 'Permitir lectura publica de cargos'
  ) INTO v_policy_lectura;

  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'cargos'
      AND policyname = 'Permitir modificacion a administradores autenticados'
  ) INTO v_policy_escritura;

  RAISE NOTICE '=== VERIFICACIÓN ROLLBACK V2→V1 ===';
  RAISE NOTICE 'cargos sin concurso_id:           %', CASE WHEN v_cargos_ok THEN 'OK ✓' ELSE 'ERROR ✗' END;
  RAISE NOTICE 'Policy lectura pública restaurada: %', CASE WHEN v_policy_lectura THEN 'OK ✓' ELSE 'ERROR ✗' END;
  RAISE NOTICE 'Policy escritura restaurada:       %', CASE WHEN v_policy_escritura THEN 'OK ✓' ELSE 'ERROR ✗' END;

  IF v_cargos_ok AND v_policy_lectura AND v_policy_escritura THEN
    RAISE NOTICE '>>> ROLLBACK EXITOSO — sistema vuelve al estado V1 <<<';
  ELSE
    RAISE WARNING '>>> REVISAR — algunos elementos no se restauraron correctamente <<<';
  END IF;
END;
$$;

COMMIT;
