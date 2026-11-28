-- =========================================================================
-- SCHEMA V2 — CONCURSOR MULTI-TIPO Y MULTI-INSTANCIA
-- Sistema de Concursos Docentes — Ministerio de Educación Chaco
-- =========================================================================
-- INSTRUCCIONES:
--   1. Ejecutar este archivo completo en el SQL Editor de Supabase.
--   2. Luego ejecutar migration_v1_to_v2.sql para migrar los datos existentes.
-- =========================================================================

-- ==========================================================================
-- SECCIÓN 1: TIPOS DE CONCURSO (catálogo fijo, editable por superadmin)
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.tipos_concurso (
  id                    TEXT PRIMARY KEY,
  label                 TEXT NOT NULL,
  permite_reservas      BOOLEAN NOT NULL DEFAULT false,
  tiene_cupo_porcentaje BOOLEAN NOT NULL DEFAULT false,
  cupo_porcentaje       NUMERIC DEFAULT NULL,
  color                 TEXT NOT NULL DEFAULT 'sky',
  icono                 TEXT NOT NULL DEFAULT 'arrow-right-left',
  descripcion           TEXT NOT NULL DEFAULT '',
  activo                BOOLEAN NOT NULL DEFAULT true,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Datos base: los 4 tipos de concurso
INSERT INTO public.tipos_concurso
  (id, label, permite_reservas, tiene_cupo_porcentaje, cupo_porcentaje, color, icono, descripcion)
VALUES
  (
    'traslado_comun',
    'Concurso de Traslado Común',
    false, true, 50,
    'sky', 'arrow-right-left',
    'Hasta el 50% de las vacantes totales. No admite reservas de 2° aspirante. Ley 647-E.'
  ),
  (
    'ingreso',
    'Concurso de Ingreso a la Docencia',
    true, false, NULL,
    'purple', 'graduation-cap',
    'Vacantes restantes después del traslado. Admite reservas de 2° aspirante sobre cargos adjudicados en esta etapa.'
  ),
  (
    'ascenso_jerarquia',
    'Concurso de Ascenso de Jerarquía',
    false, false, NULL,
    'amber', 'trending-up',
    'Concurso para ascenso en la escala jerárquica docente.'
  ),
  (
    'traslado_directores',
    'Concurso de Traslado de Directores Titulares',
    false, false, NULL,
    'rose', 'briefcase',
    'Traslado exclusivo para directores con carácter titular.'
  )
ON CONFLICT (id) DO NOTHING;

-- RLS: tipos de concurso son de lectura pública
ALTER TABLE public.tipos_concurso ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.tipos_concurso TO anon, authenticated;
GRANT ALL    ON public.tipos_concurso TO authenticated;

DROP POLICY IF EXISTS "tipos_concurso_lectura_publica" ON public.tipos_concurso;
CREATE POLICY "tipos_concurso_lectura_publica"
  ON public.tipos_concurso FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "tipos_concurso_gestion_autenticados" ON public.tipos_concurso;
CREATE POLICY "tipos_concurso_gestion_autenticados"
  ON public.tipos_concurso FOR ALL TO authenticated
  USING (true) WITH CHECK (true);


-- ==========================================================================
-- SECCIÓN 2: CONCURSOS (ediciones/instancias concretas)
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.concursos (
  id           UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo_id      TEXT    NOT NULL REFERENCES public.tipos_concurso(id),
  titulo       TEXT    NOT NULL,
  anio         INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM NOW())::INTEGER,
  estado       TEXT    NOT NULL DEFAULT 'activo'
               CHECK (estado IN ('borrador', 'activo', 'cerrado')),
  descripcion  TEXT    NOT NULL DEFAULT '',
  slug         TEXT    UNIQUE,                       -- para URLs amigables
  cerrado_at   TIMESTAMPTZ DEFAULT NULL,
  cerrado_by   TEXT    DEFAULT NULL,
  stats_cierre JSONB   DEFAULT NULL,                 -- snapshot de stats al cerrar
  created_at   TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_by   TEXT    NOT NULL DEFAULT '',
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_concursos_tipo   ON public.concursos(tipo_id);
CREATE INDEX IF NOT EXISTS idx_concursos_estado ON public.concursos(estado);
CREATE INDEX IF NOT EXISTS idx_concursos_anio   ON public.concursos(anio DESC);

-- Trigger updated_at en concursos
CREATE OR REPLACE FUNCTION public.update_concursos_timestamp()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_concursos_timestamp ON public.concursos;
CREATE TRIGGER trg_concursos_timestamp
  BEFORE UPDATE ON public.concursos
  FOR EACH ROW EXECUTE FUNCTION public.update_concursos_timestamp();

-- RLS concursos
ALTER TABLE public.concursos ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.concursos TO anon, authenticated;
GRANT ALL    ON public.concursos TO authenticated;

-- Lectura pública de concursos activos y cerrados (no borradores)
DROP POLICY IF EXISTS "concursos_lectura_publica" ON public.concursos;
CREATE POLICY "concursos_lectura_publica"
  ON public.concursos FOR SELECT
  USING (estado IN ('activo', 'cerrado'));

-- Gestión completa para autenticados
DROP POLICY IF EXISTS "concursos_gestion_autenticados" ON public.concursos;
CREATE POLICY "concursos_gestion_autenticados"
  ON public.concursos FOR ALL TO authenticated
  USING (true) WITH CHECK (true);


-- ==========================================================================
-- SECCIÓN 3: OPERADORES (roles de usuario sobre los concursos)
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.operadores (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL UNIQUE,         -- auth.users.id
  email               TEXT NOT NULL UNIQUE,
  display_name        TEXT NOT NULL DEFAULT '',
  rol                 TEXT NOT NULL DEFAULT 'operador'
                      CHECK (rol IN ('superadmin', 'admin', 'operador')),
  concursos_asignados UUID[] NOT NULL DEFAULT '{}', -- UUIDs de concursos habilitados para 'operador'
  activo              BOOLEAN NOT NULL DEFAULT true,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_by          TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_operadores_user_id ON public.operadores(user_id);
CREATE INDEX IF NOT EXISTS idx_operadores_email   ON public.operadores(email);

-- RLS operadores: solo autenticados
ALTER TABLE public.operadores ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.operadores TO authenticated;

DROP POLICY IF EXISTS "operadores_gestion_autenticados" ON public.operadores;
CREATE POLICY "operadores_gestion_autenticados"
  ON public.operadores FOR ALL TO authenticated
  USING (true) WITH CHECK (true);


-- ==========================================================================
-- SECCIÓN 4: ASPIRANTES (listas por concurso, importadas via CSV/TXT)
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.aspirantes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  concurso_id      UUID NOT NULL REFERENCES public.concursos(id) ON DELETE CASCADE,
  apellido_nombres TEXT NOT NULL,
  dni              TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_by       TEXT NOT NULL DEFAULT '',
  UNIQUE (concurso_id, dni)                         -- un aspirante por DNI por concurso
);

CREATE INDEX IF NOT EXISTS idx_aspirantes_concurso ON public.aspirantes(concurso_id);
CREATE INDEX IF NOT EXISTS idx_aspirantes_dni      ON public.aspirantes(concurso_id, dni);
-- Para búsqueda por nombre parcial (pg_trgm debe estar habilitada)
-- CREATE INDEX IF NOT EXISTS idx_aspirantes_nombre_trgm ON public.aspirantes USING gin(apellido_nombres gin_trgm_ops);

-- RLS aspirantes: solo autenticados pueden leer/escribir
ALTER TABLE public.aspirantes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.aspirantes TO authenticated;

DROP POLICY IF EXISTS "aspirantes_solo_autenticados" ON public.aspirantes;
CREATE POLICY "aspirantes_solo_autenticados"
  ON public.aspirantes FOR ALL TO authenticated
  USING (true) WITH CHECK (true);


-- ==========================================================================
-- SECCIÓN 5: MODIFICAR TABLA CARGOS (agregar concurso_id como FK)
-- ==========================================================================

-- Agregar columna concurso_id si no existe
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'cargos'
      AND column_name  = 'concurso_id'
  ) THEN
    ALTER TABLE public.cargos
      ADD COLUMN concurso_id UUID REFERENCES public.concursos(id);
  END IF;
END $$;

-- Índice para cargos por concurso (crítico para performance en vivo)
CREATE INDEX IF NOT EXISTS idx_cargos_concurso_id ON public.cargos(concurso_id);

-- Índice compuesto: concurso + estado (el filtro más común en la UI)
CREATE INDEX IF NOT EXISTS idx_cargos_concurso_estado
  ON public.cargos(concurso_id, estado);


-- ==========================================================================
-- SECCIÓN 6: RLS ACTUALIZADA EN CARGOS
-- ==========================================================================

-- Eliminar políticas anteriores (las reemplazamos por versiones multi-concurso)
DROP POLICY IF EXISTS "Permitir lectura publica de cargos" ON public.cargos;
DROP POLICY IF EXISTS "Permitir modificacion a administradores autenticados" ON public.cargos;

-- Nueva política de lectura pública:
-- Solo cargos de concursos activos o cerrados
DROP POLICY IF EXISTS "cargos_lectura_publica" ON public.cargos;
CREATE POLICY "cargos_lectura_publica"
  ON public.cargos FOR SELECT
  USING (
    -- Cargos sin concurso_id (compatibilidad con datos legacy)
    concurso_id IS NULL
    OR
    -- Cargos de concursos públicamente visibles
    EXISTS (
      SELECT 1 FROM public.concursos c
      WHERE c.id = cargos.concurso_id
        AND c.estado IN ('activo', 'cerrado')
    )
  );

-- Nueva política de escritura:
-- Solo autenticados, y SOLO si el concurso está 'activo' (no cerrado)
DROP POLICY IF EXISTS "cargos_escritura_autenticados" ON public.cargos;
CREATE POLICY "cargos_escritura_autenticados"
  ON public.cargos FOR ALL TO authenticated
  USING (
    -- Permite leer/operar sobre cargos de concursos activos (o sin concurso para legacy)
    concurso_id IS NULL
    OR
    EXISTS (
      SELECT 1 FROM public.concursos c
      WHERE c.id = cargos.concurso_id
        AND c.estado = 'activo'
    )
  )
  WITH CHECK (
    -- Al escribir, el concurso debe estar activo
    concurso_id IS NULL
    OR
    EXISTS (
      SELECT 1 FROM public.concursos c
      WHERE c.id = cargos.concurso_id
        AND c.estado = 'activo'
    )
  );


-- ==========================================================================
-- SECCIÓN 7: ACTUALIZAR concurso_config (soporte multi-concurso)
-- ==========================================================================

-- La tabla concurso_config ya existe. Agregamos soporte para almacenar
-- el UUID del concurso activo (además del tipo string legacy)
INSERT INTO public.concurso_config (key, value)
  VALUES ('active_concurso_id', '')
ON CONFLICT (key) DO NOTHING;

-- Habilitar Realtime también para las nuevas tablas
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.concursos;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.aspirantes;
EXCEPTION WHEN duplicate_object THEN null;
END $$;


-- ==========================================================================
-- SECCIÓN 8: FUNCIONES SQL
-- ==========================================================================

-- ---- 8.1: Rol del usuario autenticado actual ----
CREATE OR REPLACE FUNCTION public.get_user_rol()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT rol
  FROM public.operadores
  WHERE user_id = auth.uid()
    AND activo = true
  LIMIT 1;
$$;

-- ---- 8.2: ¿El usuario actual puede operar sobre un concurso? ----
CREATE OR REPLACE FUNCTION public.user_can_operate_concurso(p_concurso_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.operadores
    WHERE user_id = auth.uid()
      AND activo  = true
      AND (
        rol IN ('superadmin', 'admin')           -- admin/superadmin: acceso total
        OR p_concurso_id = ANY(concursos_asignados)  -- operador: solo asignados
      )
  );
$$;

-- ---- 8.3: Cierre de concurso (con snapshot de estadísticas) ----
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
BEGIN
  -- Verificar que existe
  SELECT * INTO v_concurso
  FROM public.concursos
  WHERE id = p_concurso_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Concurso no encontrado: %', p_concurso_id;
  END IF;

  IF v_concurso.estado = 'cerrado' THEN
    RAISE EXCEPTION 'El concurso ya está cerrado';
  END IF;

  -- Calcular estadísticas finales al momento del cierre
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

  -- Cerrar el concurso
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

-- ---- 8.4: Crear slug automático desde título ----
CREATE OR REPLACE FUNCTION public.generar_slug(p_titulo TEXT, p_anio INTEGER)
RETURNS TEXT
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_base TEXT;
  v_slug TEXT;
  v_counter INTEGER := 0;
BEGIN
  -- Normalizar: minúsculas, reemplazar tildes y ñ, espacios → guiones
  v_base := lower(p_titulo);
  v_base := translate(v_base, 'áéíóúàèìòùäëïöüâêîôûãõñç', 'aeiouaeiouaeiouaeiouaonc');
  v_base := regexp_replace(v_base, '[^a-z0-9]+', '-', 'g');
  v_base := trim(both '-' from v_base);
  v_base := v_base || '-' || p_anio::TEXT;

  v_slug := v_base;

  -- Garantizar unicidad
  WHILE EXISTS (SELECT 1 FROM public.concursos WHERE slug = v_slug) LOOP
    v_counter := v_counter + 1;
    v_slug := v_base || '-' || v_counter::TEXT;
  END LOOP;

  RETURN v_slug;
END;
$$;

-- Trigger para generar slug automáticamente al crear un concurso
CREATE OR REPLACE FUNCTION public.trg_concurso_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    NEW.slug := public.generar_slug(NEW.titulo, NEW.anio);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_concurso_slug ON public.concursos;
CREATE TRIGGER trg_set_concurso_slug
  BEFORE INSERT ON public.concursos
  FOR EACH ROW EXECUTE FUNCTION public.trg_concurso_slug();


-- ==========================================================================
-- SECCIÓN 9: HISTORIAL — agregar concurso_id
-- ==========================================================================
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'historial_cambios'
      AND column_name  = 'concurso_id'
  ) THEN
    ALTER TABLE public.historial_cambios
      ADD COLUMN concurso_id UUID REFERENCES public.concursos(id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_historial_concurso
  ON public.historial_cambios(concurso_id);


-- ==========================================================================
-- FIN DE SCHEMA V2
-- Continuar con: migration_v1_to_v2.sql
-- ==========================================================================
