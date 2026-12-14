-- ============================================================================
-- SISTEMA DE TRADE MARKETING — SULMINAS
-- Schema PostgreSQL para Supabase (Banco + Constraints + admin_users + RLS + Storage + Seed)
-- Execute este arquivo no SQL Editor do seu projeto Supabase.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 0. ADMINISTRADORES AUTORIZADOS (defesa em profundidade)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Função is_admin() isolada em schema privado (não exposta via PostgREST /rest/v1/rpc)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;

-- 1. PROMOTORAS
CREATE TABLE IF NOT EXISTS public.promoters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. REDES
CREATE TABLE IF NOT EXISTS public.chains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. LOJAS / PONTOS DE VENDA
CREATE TABLE IF NOT EXISTS public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id uuid NOT NULL REFERENCES public.chains(id) ON DELETE RESTRICT,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stores_chain_id ON public.stores(chain_id);

-- 4. PRODUTOS
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL DEFAULT '',
  weight_grams numeric NULL CHECK (weight_grams IS NULL OR weight_grams > 0),
  units_per_box integer NULL CHECK (units_per_box IS NULL OR units_per_box > 0),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. FECHAMENTOS DIÁRIOS
CREATE TABLE IF NOT EXISTS public.closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promoter_id uuid NOT NULL REFERENCES public.promoters(id) ON DELETE RESTRICT,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  action_date date NOT NULL,
  entry_time time NOT NULL,
  exit_time time NOT NULL,
  duration_hours numeric(6,2) NOT NULL DEFAULT 0 CHECK (duration_hours >= 0),
  store_release_delay boolean NOT NULL DEFAULT false,
  store_release_delay_reason text NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  possible_duplicate boolean NOT NULL DEFAULT false,
  total_units_sold integer NOT NULL DEFAULT 0 CHECK (total_units_sold >= 0),
  daily_rate numeric(10,2) NULL CHECK (daily_rate IS NULL OR daily_rate >= 0),

  -- Etapa 3: Estoque e Insumos
  cups_initial integer NULL CHECK (cups_initial IS NULL OR cups_initial >= 0),
  boxes_initial integer NULL CHECK (boxes_initial IS NULL OR boxes_initial >= 0),
  cups_tasting integer NULL CHECK (cups_tasting IS NULL OR cups_tasting >= 0),
  tubes_requeijao_used integer NULL CHECK (tubes_requeijao_used IS NULL OR tubes_requeijao_used >= 0),
  tubes_cheddar_used integer NULL CHECK (tubes_cheddar_used IS NULL OR tubes_cheddar_used >= 0),
  toast_packs_started integer NULL CHECK (toast_packs_started IS NULL OR toast_packs_started >= 0),
  had_losses boolean NOT NULL DEFAULT false,
  cups_lost integer NULL CHECK (cups_lost IS NULL OR cups_lost >= 0),
  loss_reasons text[] NOT NULL DEFAULT '{}',
  cups_remaining integer NULL CHECK (cups_remaining IS NULL OR cups_remaining >= 0),
  boxes_remaining integer NULL CHECK (boxes_remaining IS NULL OR boxes_remaining >= 0),
  toasts_leftover boolean NULL,
  toast_packs_leftover integer NULL CHECK (toast_packs_leftover IS NULL OR toast_packs_leftover >= 0),
  supply_toasts_status text NOT NULL DEFAULT 'Suficiente para o próximo dia',
  supply_spoons_status text NOT NULL DEFAULT 'Suficiente para o próximo dia',
  supply_napkins_status text NOT NULL DEFAULT 'Suficiente para o próximo dia',

  -- Etapa 4: Concorrência (visão geral)
  sulminas_exposure text NULL,
  competitor_notes text NULL,

  -- Etapa 5: Degustação e Voz do Consumidor
  clients_tasted integer NULL CHECK (clients_tasted IS NULL OR clients_tasted >= 0),
  clients_bought_after_tasting integer NULL CHECK (clients_bought_after_tasting IS NULL OR clients_bought_after_tasting >= 0),
  promoter_perception text NULL,
  consumer_comments text[] NOT NULL DEFAULT '{}',
  consumer_notes text NULL,

  -- Etapa 6: Status do Produto no PDV
  gondola_status text NOT NULL,
  pdv_supplies_status text NOT NULL,
  general_notes text NULL,
  restock_request text NULL,
  has_critical_alert boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT exit_after_entry CHECK (exit_time > entry_time),
  CONSTRAINT delay_needs_reason CHECK (store_release_delay = false OR coalesce(store_release_delay_reason, '') <> ''),
  CONSTRAINT bought_le_tasted CHECK (
    clients_bought_after_tasting IS NULL
    OR clients_tasted IS NULL
    OR clients_bought_after_tasting <= clients_tasted
  )
);

CREATE INDEX IF NOT EXISTS idx_closings_action_date ON public.closings(action_date DESC);
CREATE INDEX IF NOT EXISTS idx_closings_promoter_id ON public.closings(promoter_id);
CREATE INDEX IF NOT EXISTS idx_closings_store_id ON public.closings(store_id);
CREATE INDEX IF NOT EXISTS idx_closings_dup_check ON public.closings(promoter_id, store_id, action_date);

-- 6. VENDAS POR PRODUTO EM CADA FECHAMENTO
CREATE TABLE IF NOT EXISTS public.closing_product_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closing_id uuid NOT NULL REFERENCES public.closings(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  worked boolean NOT NULL DEFAULT false,
  quantity_sold integer NULL CHECK (quantity_sold IS NULL OR quantity_sold >= 0),
  store_price numeric(10,2) NULL CHECK (store_price IS NULL OR store_price >= 0),
  initial_stock integer NULL CHECK (initial_stock IS NULL OR initial_stock >= 0),
  final_stock integer NULL CHECK (final_stock IS NULL OR final_stock >= 0),
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (closing_id, product_id),
  CONSTRAINT worked_needs_data CHECK (worked = false OR (quantity_sold IS NOT NULL AND store_price IS NOT NULL)),
  CONSTRAINT not_worked_no_data CHECK (worked = true OR (quantity_sold IS NULL AND store_price IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_cps_closing_id ON public.closing_product_sales(closing_id);
CREATE INDEX IF NOT EXISTS idx_cps_product_id ON public.closing_product_sales(product_id);

-- 7. CONCORRENTES POR FECHAMENTO
CREATE TABLE IF NOT EXISTS public.closing_competitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closing_id uuid NOT NULL REFERENCES public.closings(id) ON DELETE CASCADE,
  brand_name text NOT NULL,
  product_name text NOT NULL,
  related_product_id uuid NULL REFERENCES public.products(id) ON DELETE SET NULL,
  weight_grams numeric NULL CHECK (weight_grams IS NULL OR weight_grams > 0),
  shelf_price numeric(10,2) NULL CHECK (shelf_price IS NULL OR shelf_price >= 0),
  on_promotion text NULL,
  declared_quantity_sold integer NULL CHECK (declared_quantity_sold IS NULL OR declared_quantity_sold >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cc_closing_id ON public.closing_competitors(closing_id);
CREATE INDEX IF NOT EXISTS idx_cc_related_product_id ON public.closing_competitors(related_product_id);

-- 8. FOTOS DOS FECHAMENTOS
CREATE TABLE IF NOT EXISTS public.closing_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closing_id uuid NOT NULL REFERENCES public.closings(id) ON DELETE CASCADE,
  photo_type text NOT NULL CHECK (photo_type IN ('gondola', 'promoter', 'competitor', 'damaged_expired', 'extra')),
  storage_path text NOT NULL,
  caption text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cp_closing_id ON public.closing_photos(closing_id);

-- 9. HISTÓRICO DE ALTERAÇÕES ADMINISTRATIVAS (AUDITORIA)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_email text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NULL,
  details jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- ============================================================================
-- SEGURANÇA: ROW LEVEL SECURITY (RLS) VIA private.is_admin()
-- ============================================================================

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'admin_users', 'promoters', 'chains', 'stores', 'products',
    'closings', 'closing_product_sales', 'closing_competitors',
    'closing_photos', 'audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Admin full access on %I" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "Admin full access on %I" ON public.%I FOR ALL TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());',
      tbl, tbl
    );
  END LOOP;
END $$;

-- ============================================================================
-- STORAGE BUCKET PRIVADO PARA FOTOS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'closing-photos',
  'closing-photos',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Admin read closing photos" ON storage.objects;
CREATE POLICY "Admin read closing photos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'closing-photos' AND private.is_admin());

DROP POLICY IF EXISTS "Admin delete closing photos" ON storage.objects;
CREATE POLICY "Admin delete closing photos"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'closing-photos' AND private.is_admin());

-- ============================================================================
-- CADASTRO INICIAL (SEED SEM DADOS FICTÍCIOS DE VENDAS)
-- ============================================================================

INSERT INTO public.promoters (name, active)
SELECT v.name, true
FROM (VALUES
  ('Brenda Palmeira'),
  ('Erika Lays dos Santos'),
  ('Julia Anjos'),
  ('Julia Eloisa Simões'),
  ('Julia Romeu'),
  ('Klaryce Ribeiro Linan'),
  ('Nicolly Inacio')
) AS v(name)
WHERE NOT EXISTS (
  SELECT 1 FROM public.promoters p WHERE lower(p.name) = lower(v.name)
);

INSERT INTO public.chains (name, active)
VALUES
  ('ATACADÃO', true),
  ('BARBOSA', true),
  ('MAX MUFFATO', true)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.stores (chain_id, name, active)
SELECT c.id, v.store_name, true
FROM (VALUES
  ('ATACADÃO', 'Atacadão - Vila Maria Matriz'),
  ('ATACADÃO', 'Atacadão - Tamboré - Barueri'),
  ('ATACADÃO', 'Atacadão - Guarulhos Aeroporto'),
  ('ATACADÃO', 'Atacadão - Itaquera'),
  ('BARBOSA', 'Barbosa - Guarulhos Centro'),
  ('MAX MUFFATO', 'Max Muffato - Interlagos'),
  ('MAX MUFFATO', 'Max Muffato - Butantã'),
  ('MAX MUFFATO', 'Max Muffato - Água Branca')
) AS v(chain_name, store_name)
JOIN public.chains c ON c.name = v.chain_name
WHERE NOT EXISTS (
  SELECT 1 FROM public.stores s WHERE lower(s.name) = lower(v.store_name)
);

INSERT INTO public.products (name, category, weight_grams, active, sort_order)
SELECT v.name, v.category, NULL::numeric, true, v.sort_order
FROM (VALUES
  ('Requeijão Profissional Roseli', 'Requeijão Profissional', 1),
  ('Cheddar Profissional Roseli', 'Cheddar Profissional', 2),
  ('Roseli Copo', 'Requeijão Copo', 3)
) AS v(name, category, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.products p WHERE lower(p.name) = lower(v.name)
);
