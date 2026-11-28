-- =========================================================================
-- ESQUEMA SQL COMPLETO V2 — INSTALACIÓN LIMPIA
-- Sistema de Concursos Docentes — Ministerio de Educación Chaco
-- Cargos Bibliotecarios (Ley 647-E Art. 266)
-- =========================================================================
-- Para instalaciones desde cero, ejecutar SOLO ESTE ARCHIVO.
-- Para actualizar una instalación V1 existente, ejecutar:
--   1. supabase/schema_v2.sql
--   2. supabase/migration_v1_to_v2.sql
-- =========================================================================


-- ==========================================================================
-- TIPOS ENUM
-- ==========================================================================

DO $$ BEGIN
  CREATE TYPE estado_cargo AS ENUM (
    'no_habilitada',
    'disponible',
    'asignada',
    'reservada'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;


-- ==========================================================================
-- TABLA: tipos_concurso
-- Catálogo de tipos de concurso disponibles en el sistema
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.tipos_concurso (
  id                    TEXT PRIMARY KEY,
  label                 TEXT    NOT NULL,
  permite_reservas      BOOLEAN NOT NULL DEFAULT false,
  tiene_cupo_porcentaje BOOLEAN NOT NULL DEFAULT false,
  cupo_porcentaje       NUMERIC DEFAULT NULL,
  color                 TEXT    NOT NULL DEFAULT 'sky',
  icono                 TEXT    NOT NULL DEFAULT 'arrow-right-left',
  descripcion           TEXT    NOT NULL DEFAULT '',
  activo                BOOLEAN NOT NULL DEFAULT true,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

INSERT INTO public.tipos_concurso
  (id, label, permite_reservas, tiene_cupo_porcentaje, cupo_porcentaje, color, icono, descripcion)
VALUES
  ('traslado_comun',       'Concurso de Traslado Común',                    false, true,  50,   'sky',    'arrow-right-left', 'Hasta el 50% de las vacantes totales. Sin reservas. Ley 647-E.'),
  ('ingreso',              'Concurso de Ingreso a la Docencia',              true,  false, NULL, 'purple', 'graduation-cap',   'Vacantes restantes. Admite reservas de 2° aspirante.'),
  ('ascenso_jerarquia',    'Concurso de Ascenso de Jerarquía',               false, false, NULL, 'amber',  'trending-up',      'Concurso para ascenso en la escala jerárquica docente.'),
  ('traslado_directores',  'Concurso de Traslado de Directores Titulares',   false, false, NULL, 'rose',   'briefcase',        'Traslado exclusivo para directores con carácter titular.')
ON CONFLICT (id) DO NOTHING;


-- ==========================================================================
-- TABLA: concursos
-- Ediciones/instancias concretas de cada tipo de concurso
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.concursos (
  id           UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo_id      TEXT    NOT NULL REFERENCES public.tipos_concurso(id),
  titulo       TEXT    NOT NULL,
  anio         INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM NOW())::INTEGER,
  estado       TEXT    NOT NULL DEFAULT 'activo'
               CHECK (estado IN ('borrador', 'activo', 'cerrado')),
  descripcion  TEXT    NOT NULL DEFAULT '',
  slug         TEXT    UNIQUE,
  cerrado_at   TIMESTAMPTZ DEFAULT NULL,
  cerrado_by   TEXT    DEFAULT NULL,
  stats_cierre JSONB   DEFAULT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_by   TEXT    NOT NULL DEFAULT '',
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_concursos_tipo   ON public.concursos(tipo_id);
CREATE INDEX IF NOT EXISTS idx_concursos_estado ON public.concursos(estado);
CREATE INDEX IF NOT EXISTS idx_concursos_anio   ON public.concursos(anio DESC);


-- ==========================================================================
-- TABLA: operadores
-- Usuarios con roles sobre los concursos (superadmin / admin / operador)
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.operadores (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL UNIQUE,
  email               TEXT NOT NULL UNIQUE,
  display_name        TEXT NOT NULL DEFAULT '',
  rol                 TEXT NOT NULL DEFAULT 'operador'
                      CHECK (rol IN ('superadmin', 'admin', 'operador')),
  concursos_asignados UUID[] NOT NULL DEFAULT '{}',
  activo              BOOLEAN NOT NULL DEFAULT true,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_by          TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_operadores_user_id ON public.operadores(user_id);
CREATE INDEX IF NOT EXISTS idx_operadores_email   ON public.operadores(email);


-- ==========================================================================
-- TABLA: aspirantes
-- Listas de aspirantes por concurso, importadas via CSV/TXT
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.aspirantes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  concurso_id      UUID NOT NULL REFERENCES public.concursos(id) ON DELETE CASCADE,
  apellido_nombres TEXT NOT NULL,
  dni              TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_by       TEXT NOT NULL DEFAULT '',
  UNIQUE (concurso_id, dni)
);

CREATE INDEX IF NOT EXISTS idx_aspirantes_concurso ON public.aspirantes(concurso_id);
CREATE INDEX IF NOT EXISTS idx_aspirantes_dni      ON public.aspirantes(concurso_id, dni);


-- ==========================================================================
-- TABLA: cargos
-- Vacantes del concurso con sus estados y adjudicaciones
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.cargos (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  orden      INTEGER NOT NULL UNIQUE,
  region     TEXT    NOT NULL,
  nombre     TEXT    NOT NULL,
  bp         TEXT    NOT NULL DEFAULT '',
  cat        TEXT    NOT NULL DEFAULT '',
  mod        TEXT    NOT NULL DEFAULT '',
  zona       TEXT    NOT NULL DEFAULT '',
  jornada    TEXT    NOT NULL DEFAULT '',
  localidad  TEXT    NOT NULL,
  origen     TEXT    NOT NULL DEFAULT '',
  estado     estado_cargo NOT NULL DEFAULT 'disponible',

  -- Referencia al concurso en que opera este cargo
  concurso_id         UUID REFERENCES public.concursos(id),

  -- Legacy (mantener durante transición; usar concurso_id en código nuevo)
  concurso_asignacion TEXT DEFAULT NULL,

  -- Titular adjudicado
  titular_nombre  TEXT      DEFAULT '',
  titular_dni     TEXT      DEFAULT '',
  titular_puntaje NUMERIC   DEFAULT NULL,
  titular_fecha   TIMESTAMPTZ DEFAULT NULL,

  -- Reserva (2° aspirante)
  reserva_nombre  TEXT      DEFAULT '',
  reserva_dni     TEXT      DEFAULT '',
  reserva_puntaje NUMERIC   DEFAULT NULL,
  reserva_fecha   TIMESTAMPTZ DEFAULT NULL,

  -- Normativa y observaciones
  etiqueta_normativa TEXT NOT NULL DEFAULT '',
  observaciones      TEXT NOT NULL DEFAULT '',

  -- Auditoría
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_by TEXT        NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_cargos_orden          ON public.cargos(orden);
CREATE INDEX IF NOT EXISTS idx_cargos_estado         ON public.cargos(estado);
CREATE INDEX IF NOT EXISTS idx_cargos_region         ON public.cargos(region);
CREATE INDEX IF NOT EXISTS idx_cargos_localidad      ON public.cargos(localidad);
CREATE INDEX IF NOT EXISTS idx_cargos_concurso_id    ON public.cargos(concurso_id);
CREATE INDEX IF NOT EXISTS idx_cargos_concurso_estado ON public.cargos(concurso_id, estado);
CREATE INDEX IF NOT EXISTS idx_cargos_updated_at     ON public.cargos(updated_at DESC);


-- ==========================================================================
-- TABLA: historial_cambios
-- Auditoría de todas las modificaciones sobre cargos
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.historial_cambios (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cargo_id        UUID REFERENCES public.cargos(id) ON DELETE CASCADE,
  concurso_id     UUID REFERENCES public.concursos(id),
  orden           INTEGER      NOT NULL,
  estado_anterior estado_cargo NOT NULL,
  estado_nuevo    estado_cargo NOT NULL,
  datos_anteriores JSONB       NOT NULL,
  datos_nuevos    JSONB        NOT NULL,
  usuario         TEXT         NOT NULL DEFAULT 'admin',
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_historial_cargo_id   ON public.historial_cambios(cargo_id);
CREATE INDEX IF NOT EXISTS idx_historial_concurso   ON public.historial_cambios(concurso_id);
CREATE INDEX IF NOT EXISTS idx_historial_created_at ON public.historial_cambios(created_at DESC);


-- ==========================================================================
-- TABLA: concurso_config
-- Configuración global de la app (clave/valor)
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.concurso_config (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Configuración inicial
INSERT INTO public.concurso_config (key, value) VALUES
  ('active_concurso',    'traslado'),   -- legacy: tipo activo
  ('active_concurso_id', '')            -- nuevo: UUID del concurso activo
ON CONFLICT (key) DO NOTHING;


-- ==========================================================================
-- TRIGGERS
-- ==========================================================================

-- updated_at en cargos
CREATE OR REPLACE FUNCTION public.update_cargos_timestamp()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cargos_timestamp ON public.cargos;
CREATE TRIGGER trg_cargos_timestamp
  BEFORE UPDATE ON public.cargos
  FOR EACH ROW EXECUTE FUNCTION public.update_cargos_timestamp();

-- updated_at en concursos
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

-- Slug automático en concursos
CREATE OR REPLACE FUNCTION public.generar_slug(p_titulo TEXT, p_anio INTEGER)
RETURNS TEXT LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_base TEXT;
  v_slug TEXT;
  v_counter INTEGER := 0;
BEGIN
  v_base := lower(p_titulo);
  v_base := translate(v_base, 'áéíóúàèìòùäëïöüâêîôûãõñç', 'aeiouaeiouaeiouaeiouaonc');
  v_base := regexp_replace(v_base, '[^a-z0-9]+', '-', 'g');
  v_base := trim(both '-' from v_base);
  v_base := v_base || '-' || p_anio::TEXT;
  v_slug := v_base;
  WHILE EXISTS (SELECT 1 FROM public.concursos WHERE slug = v_slug) LOOP
    v_counter := v_counter + 1;
    v_slug := v_base || '-' || v_counter::TEXT;
  END LOOP;
  RETURN v_slug;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_concurso_slug()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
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
-- FUNCIONES SQL
-- ==========================================================================

-- Rol del usuario actual
CREATE OR REPLACE FUNCTION public.get_user_rol()
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public, pg_temp AS $$
  SELECT rol FROM public.operadores
  WHERE user_id = auth.uid() AND activo = true LIMIT 1;
$$;

-- ¿Puede el usuario actual operar sobre el concurso?
CREATE OR REPLACE FUNCTION public.user_can_operate_concurso(p_concurso_id UUID)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.operadores
    WHERE user_id = auth.uid() AND activo = true
      AND (
        rol IN ('superadmin', 'admin')
        OR p_concurso_id = ANY(concursos_asignados)
      )
  );
$$;

-- Cierre de concurso con snapshot de estadísticas
CREATE OR REPLACE FUNCTION public.cerrar_concurso(p_concurso_id UUID, p_usuario TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_concurso public.concursos%ROWTYPE;
  v_stats    JSONB;
BEGIN
  SELECT * INTO v_concurso FROM public.concursos WHERE id = p_concurso_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Concurso no encontrado: %', p_concurso_id; END IF;
  IF v_concurso.estado = 'cerrado' THEN RAISE EXCEPTION 'El concurso ya está cerrado'; END IF;

  SELECT jsonb_build_object(
    'total_cargos',   COUNT(*),
    'asignadas',      COUNT(*) FILTER (WHERE estado = 'asignada'),
    'reservadas',     COUNT(*) FILTER (WHERE estado = 'reservada'),
    'disponibles',    COUNT(*) FILTER (WHERE estado = 'disponible'),
    'no_habilitadas', COUNT(*) FILTER (WHERE estado = 'no_habilitada'),
    'cerrado_at',     timezone('utc', now())::TEXT,
    'cerrado_por',    p_usuario
  ) INTO v_stats
  FROM public.cargos WHERE concurso_id = p_concurso_id;

  UPDATE public.concursos
  SET estado = 'cerrado', cerrado_at = timezone('utc', now()),
      cerrado_by = p_usuario, stats_cierre = v_stats
  WHERE id = p_concurso_id;

  RETURN jsonb_build_object('success', true, 'stats', v_stats);
END;
$$;


-- ==========================================================================
-- ROW LEVEL SECURITY (RLS)
-- ==========================================================================

-- Grants base
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.tipos_concurso   TO anon, authenticated;
GRANT SELECT ON public.concursos        TO anon, authenticated;
GRANT SELECT ON public.concurso_config  TO anon, authenticated;
GRANT SELECT ON public.cargos           TO anon;
GRANT ALL    ON public.cargos           TO authenticated;
GRANT ALL    ON public.historial_cambios TO authenticated;
GRANT ALL    ON public.concursos        TO authenticated;
GRANT ALL    ON public.tipos_concurso   TO authenticated;
GRANT ALL    ON public.concurso_config  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.aspirantes   TO authenticated;
GRANT SELECT, INSERT, UPDATE         ON public.operadores   TO authenticated;

-- Habilitar RLS
ALTER TABLE public.tipos_concurso   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.concursos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operadores       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aspirantes       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cargos           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historial_cambios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.concurso_config  ENABLE ROW LEVEL SECURITY;

-- ---- tipos_concurso ----
DROP POLICY IF EXISTS "tipos_concurso_lectura_publica"      ON public.tipos_concurso;
DROP POLICY IF EXISTS "tipos_concurso_gestion_autenticados" ON public.tipos_concurso;
CREATE POLICY "tipos_concurso_lectura_publica"
  ON public.tipos_concurso FOR SELECT USING (true);
CREATE POLICY "tipos_concurso_gestion_autenticados"
  ON public.tipos_concurso FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ---- concursos ----
DROP POLICY IF EXISTS "concursos_lectura_publica"      ON public.concursos;
DROP POLICY IF EXISTS "concursos_gestion_autenticados" ON public.concursos;
CREATE POLICY "concursos_lectura_publica"
  ON public.concursos FOR SELECT USING (estado IN ('activo', 'cerrado'));
CREATE POLICY "concursos_gestion_autenticados"
  ON public.concursos FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ---- cargos ----
DROP POLICY IF EXISTS "Permitir lectura publica de cargos"                    ON public.cargos;
DROP POLICY IF EXISTS "Permitir modificacion a administradores autenticados"  ON public.cargos;
DROP POLICY IF EXISTS "cargos_lectura_publica"                                ON public.cargos;
DROP POLICY IF EXISTS "cargos_escritura_autenticados"                         ON public.cargos;

CREATE POLICY "cargos_lectura_publica"
  ON public.cargos FOR SELECT
  USING (
    concurso_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.concursos c
      WHERE c.id = cargos.concurso_id AND c.estado IN ('activo', 'cerrado')
    )
  );

CREATE POLICY "cargos_escritura_autenticados"
  ON public.cargos FOR ALL TO authenticated
  USING (
    concurso_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.concursos c
      WHERE c.id = cargos.concurso_id AND c.estado = 'activo'
    )
  )
  WITH CHECK (
    concurso_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.concursos c
      WHERE c.id = cargos.concurso_id AND c.estado = 'activo'
    )
  );

-- ---- historial_cambios ----
DROP POLICY IF EXISTS "Permitir lectura y registro de historial a autenticados" ON public.historial_cambios;
DROP POLICY IF EXISTS "historial_autenticados" ON public.historial_cambios;
CREATE POLICY "historial_autenticados"
  ON public.historial_cambios FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ---- concurso_config ----
DROP POLICY IF EXISTS "Permitir lectura publica de config"        ON public.concurso_config;
DROP POLICY IF EXISTS "Permitir modificacion de config a autenticados" ON public.concurso_config;
CREATE POLICY "config_lectura_publica"
  ON public.concurso_config FOR SELECT USING (true);
CREATE POLICY "config_escritura_autenticados"
  ON public.concurso_config FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ---- operadores ----
CREATE POLICY "operadores_gestion_autenticados"
  ON public.operadores FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ---- aspirantes ----
CREATE POLICY "aspirantes_solo_autenticados"
  ON public.aspirantes FOR ALL TO authenticated USING (true) WITH CHECK (true);


-- ==========================================================================
-- REALTIME
-- ==========================================================================

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.cargos;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.concursos;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.aspirantes;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.concurso_config;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- =========================================================================
-- FIN DEL SCHEMA V2
-- =========================================================================
