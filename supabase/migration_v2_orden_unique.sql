-- =========================================================================
-- AJUSTE DE UNICIDAD DE ORDEN POR CONCURSO
-- Permite que cada concurso tenga su propia numeración (Orden 1, 2, 3...)
-- =========================================================================

BEGIN;

-- Eliminar constraint UNIQUE global sobre 'orden' si existe
ALTER TABLE public.cargos DROP CONSTRAINT IF EXISTS cargos_orden_key;

-- Crear índice único compuesto (concurso_id, orden) para cargos con concurso asignado
CREATE UNIQUE INDEX IF NOT EXISTS idx_cargos_concurso_orden_unique
  ON public.cargos(concurso_id, orden)
  WHERE concurso_id IS NOT NULL;

COMMIT;
