-- =========================================================================
-- HARDENING RLS V2 — SEGURIDAD POR ROLES + ALINEACIÓN DE ASPIRANTES
-- Ejecutar en el SQL Editor de Supabase (idempotente)
-- =========================================================================

-- 0. Asegurar función get_user_rol() con reconocimiento del superadmin raíz
CREATE OR REPLACE FUNCTION public.get_user_rol()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT rol FROM public.operadores WHERE user_id = auth.uid() AND activo = true LIMIT 1),
    CASE WHEN lower(COALESCE(auth.jwt() ->> 'email', '')) = 'admin@concursor.com' THEN 'superadmin' ELSE NULL END
  );
$$;

-- 1. Alinear columna `etapa` y constraint único en `aspirantes`
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'aspirantes'
      AND column_name  = 'etapa'
  ) THEN
    ALTER TABLE public.aspirantes ADD COLUMN etapa TEXT DEFAULT NULL;
  END IF;
END $$;

ALTER TABLE public.aspirantes DROP CONSTRAINT IF EXISTS aspirantes_concurso_id_dni_key;
DROP INDEX IF EXISTS idx_aspirantes_concurso_etapa_dni;
CREATE UNIQUE INDEX idx_aspirantes_concurso_etapa_dni
  ON public.aspirantes(concurso_id, COALESCE(etapa, ''), dni);

-- 2. Endurecer RLS de `operadores`: solo superadmin gestiona, cada usuario lee su propia fila
DROP POLICY IF EXISTS "operadores_gestion_autenticados" ON public.operadores;
DROP POLICY IF EXISTS "operadores_lectura_propia_o_superadmin" ON public.operadores;
DROP POLICY IF EXISTS "operadores_escritura_superadmin" ON public.operadores;

CREATE POLICY "operadores_lectura_propia_o_superadmin"
  ON public.operadores FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.get_user_rol() = 'superadmin'
  );

CREATE POLICY "operadores_escritura_superadmin"
  ON public.operadores FOR ALL TO authenticated
  USING (public.get_user_rol() = 'superadmin')
  WITH CHECK (public.get_user_rol() = 'superadmin');

-- 3. Endurecer RLS de `concursos`
DROP POLICY IF EXISTS "concursos_gestion_autenticados" ON public.concursos;
DROP POLICY IF EXISTS "concursos_lectura_autenticados" ON public.concursos;
DROP POLICY IF EXISTS "concursos_escritura_admin" ON public.concursos;
DROP POLICY IF EXISTS "concursos_update_admin" ON public.concursos;
DROP POLICY IF EXISTS "concursos_delete_superadmin" ON public.concursos;

CREATE POLICY "concursos_lectura_autenticados"
  ON public.concursos FOR SELECT TO authenticated
  USING (
    estado IN ('activo', 'cerrado')
    OR public.get_user_rol() IN ('superadmin', 'admin')
    OR public.user_can_operate_concurso(id)
  );

CREATE POLICY "concursos_escritura_admin"
  ON public.concursos FOR INSERT TO authenticated
  WITH CHECK (public.get_user_rol() IN ('superadmin', 'admin'));

CREATE POLICY "concursos_update_admin"
  ON public.concursos FOR UPDATE TO authenticated
  USING (public.get_user_rol() IN ('superadmin', 'admin'))
  WITH CHECK (public.get_user_rol() IN ('superadmin', 'admin'));

CREATE POLICY "concursos_delete_superadmin"
  ON public.concursos FOR DELETE TO authenticated
  USING (public.get_user_rol() = 'superadmin');

-- 4. Endurecer RLS de `cargos`
DROP POLICY IF EXISTS "cargos_escritura_autenticados" ON public.cargos;
CREATE POLICY "cargos_escritura_autenticados"
  ON public.cargos FOR ALL TO authenticated
  USING (
    public.get_user_rol() IN ('superadmin', 'admin')
    OR (
      concurso_id IS NOT NULL
      AND public.user_can_operate_concurso(concurso_id)
      AND EXISTS (
        SELECT 1 FROM public.concursos c
        WHERE c.id = cargos.concurso_id
          AND c.estado IN ('activo', 'borrador')
      )
    )
  )
  WITH CHECK (
    public.get_user_rol() IN ('superadmin', 'admin')
    OR (
      concurso_id IS NOT NULL
      AND public.user_can_operate_concurso(concurso_id)
      AND EXISTS (
        SELECT 1 FROM public.concursos c
        WHERE c.id = cargos.concurso_id
          AND c.estado IN ('activo', 'borrador')
      )
    )
  );

-- 5. Endurecer `aspirantes`
DROP POLICY IF EXISTS "aspirantes_solo_autenticados" ON public.aspirantes;
CREATE POLICY "aspirantes_solo_autenticados"
  ON public.aspirantes FOR ALL TO authenticated
  USING (public.get_user_rol() IN ('superadmin', 'admin') OR public.user_can_operate_concurso(concurso_id))
  WITH CHECK (public.get_user_rol() IN ('superadmin', 'admin') OR public.user_can_operate_concurso(concurso_id));

-- 6. Endurecer `tipos_concurso` y `concurso_config`
DROP POLICY IF EXISTS "tipos_concurso_gestion_autenticados" ON public.tipos_concurso;
CREATE POLICY "tipos_concurso_gestion_autenticados"
  ON public.tipos_concurso FOR ALL TO authenticated
  USING (public.get_user_rol() = 'superadmin')
  WITH CHECK (public.get_user_rol() = 'superadmin');

DROP POLICY IF EXISTS "config_escritura_autenticados" ON public.concurso_config;
CREATE POLICY "config_escritura_autenticados"
  ON public.concurso_config FOR ALL TO authenticated
  USING (public.get_user_rol() IN ('superadmin', 'admin'))
  WITH CHECK (public.get_user_rol() IN ('superadmin', 'admin'));

-- 7. Validar rol dentro del RPC `cerrar_concurso`
CREATE OR REPLACE FUNCTION public.cerrar_concurso(
  p_concurso_id UUID,
  p_usuario     TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_concurso public.concursos%ROWTYPE;
  v_stats    JSONB;
  v_rol      TEXT;
BEGIN
  v_rol := public.get_user_rol();
  IF v_rol IS NULL OR v_rol NOT IN ('superadmin', 'admin') THEN
    RAISE EXCEPTION 'Permiso denegado: solo Admin o Superadmin puede cerrar un concurso';
  END IF;

  SELECT * INTO v_concurso
  FROM public.concursos
  WHERE id = p_concurso_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Concurso no encontrado: %', p_concurso_id;
  END IF;

  IF v_concurso.estado = 'cerrado' THEN
    RAISE EXCEPTION 'El concurso ya está cerrado';
  END IF;

  SELECT jsonb_build_object(
    'total_cargos',   COUNT(*),
    'asignadas',      COUNT(*) FILTER (WHERE estado = 'asignada'),
    'reservadas',     COUNT(*) FILTER (WHERE estado = 'reservada'),
    'disponibles',    COUNT(*) FILTER (WHERE estado = 'disponible'),
    'no_habilitadas', COUNT(*) FILTER (WHERE estado = 'no_habilitada'),
    'cerrado_at',     timezone('utc', now())::TEXT,
    'cerrado_por',    p_usuario
  ) INTO v_stats
  FROM public.cargos
  WHERE concurso_id = p_concurso_id;

  UPDATE public.concursos
  SET
    estado       = 'cerrado',
    cerrado_at   = timezone('utc', now()),
    cerrado_by   = p_usuario,
    stats_cierre = v_stats
  WHERE id = p_concurso_id;

  RETURN jsonb_build_object('success', true, 'stats', v_stats);
END;
$$;
