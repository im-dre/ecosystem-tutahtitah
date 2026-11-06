-- =============================================================================
-- TUTAHTITAH ECOSYSTEM — ZERO-DOWNTIME UNIFIED HYBRID SCHEMA MIGRATION
-- File: order_schema_migration.sql
-- Cakupan: Fase 1 (Additive Schema & Backfill) & Fase 2 (Jembatan Gaib / Triggers)
-- ditambah Blueprint Fase 4 (Cleanup Commands - Commented Out)
-- =============================================================================
-- PRINSIP ARSITEKTUR (CTO BASELINE):
-- 1. Zero-Downtime (Additive): Tidak menghapus atau mengubah tipe kolom legacy
--    (total_price, total_amount, items, raw_order_text, status) secara destruktif
--    agar Aplikasi Internal (App.jsx), Customer App, dan Portal UMKM tetap jalan 100%.
-- 2. Kanonisasi Finansial:
--    - subtotal_items : Harga murni barang/jasa sebelum ongkir.
--                       Precedence legacy: COALESCE(NULLIF(total_price, 0), total_amount, 0)
--    - delivery_fee   : Biaya pengiriman / ongkir (default 0).
--    - grand_total    : Satu-satunya sumber kebenaran tagihan final (subtotal_items + delivery_fee).
-- 3. Pemisahan State Kendala Lapangan:
--    - issue_status   : Kolom atribut khusus ('hold', 'waiting_customer') yang dipisahkan
--                       dari lifecycle utama pesanan, namun tetap disinkronkan dua arah
--                       selama masa transisi Fase 2.
-- 4. Fleksibilitas Order Manual (Jastip) & Katalog:
--    - orders.merchant_id boleh NULL (mendukung Jastip bebas non-mitra).
--    - order_items.product_id boleh NULL jika custom_name diisi (barang non-katalog).
-- =============================================================================

BEGIN;

-- =============================================================================
-- FASE 1: ADDITIVE SCHEMA CHANGES (TAMBAH, JANGAN HAPUS)
-- =============================================================================

-- 1.1 Tambahkan kolom kanonis baru pada tabel public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS subtotal_items numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grand_total numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS order_source text,
  ADD COLUMN IF NOT EXISTS issue_status text,
  ADD COLUMN IF NOT EXISTS inputted_by text;

-- Pastikan merchant_id pada public.orders bersifat NULLABLE (mendukung Jastip non-mitra)
ALTER TABLE public.orders
  ALTER COLUMN merchant_id DROP NOT NULL;

-- 1.2 Tambahkan constraint validasi yang aman (idempotent) pada public.orders
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_order_source_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_order_source_check
      CHECK (order_source IN ('APP', 'ADMIN_MANUAL'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_issue_status_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_issue_status_check
      CHECK (issue_status IS NULL OR issue_status IN ('hold', 'waiting_customer'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_financial_non_negative_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_financial_non_negative_check
      CHECK (
        COALESCE(subtotal_items, 0) >= 0
        AND COALESCE(delivery_fee, 0) >= 0
        AND COALESCE(grand_total, 0) >= 0
      );
  END IF;
END
$$;

-- 1.3 Upgrade struktur tabel public.order_items untuk mendukung Hybrid Item (Katalog + Custom Jastip)
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  custom_name text,
  price_per_item numeric NOT NULL DEFAULT 0,
  quantity integer NOT NULL DEFAULT 1,
  subtotal numeric NOT NULL DEFAULT 0,
  notes text,
  selected_variants jsonb,
  is_auto_synced boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- Jika tabel order_items sudah ada sebelumnya dengan product_id NOT NULL, longgarkan & lengkapi kolomnya
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS custom_name text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS selected_variants jsonb,
  ADD COLUMN IF NOT EXISTS is_auto_synced boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();

ALTER TABLE public.order_items
  ALTER COLUMN product_id DROP NOT NULL;

-- Constraint validasi hybrid order_items sesuai TUTAHTITAH_ECOSYSTEM_STATE.md (Bagian 5.3)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_items_identity_check'
  ) THEN
    ALTER TABLE public.order_items
      ADD CONSTRAINT order_items_identity_check
      CHECK ((product_id IS NOT NULL) OR (custom_name IS NOT NULL AND btrim(custom_name) <> ''));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_items_values_check'
  ) THEN
    ALTER TABLE public.order_items
      ADD CONSTRAINT order_items_values_check
      CHECK (
        quantity > 0
        AND price_per_item >= 0
        AND subtotal >= 0
      );
  END IF;
END
$$;

-- Index performa untuk query laporan, join order, dan filter source
CREATE INDEX IF NOT EXISTS order_items_order_id_idx ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_product_id_idx ON public.order_items (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_order_source_idx ON public.orders (order_source);
CREATE INDEX IF NOT EXISTS orders_issue_status_idx ON public.orders (issue_status) WHERE issue_status IS NOT NULL;


-- =============================================================================
-- FASE 2: PASANG "JEMBATAN GAIB" (DATABASE COMPATIBILITY TRIGGERS)
-- =============================================================================

-- 2.1 Trigger Function: Sinkronisasi Dua Arah Kolom Finansial, Source, dan Issue Status pada `orders`
CREATE OR REPLACE FUNCTION public.fn_orders_hybrid_bridge_before()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_legacy_subtotal numeric;
  v_effective_subtotal numeric;
  v_effective_fee numeric;
BEGIN
  -- A. Deteksi otomatis `order_source` bila belum dikirim oleh aplikasi legacy
  IF NEW.order_source IS NULL THEN
    IF NEW.inputted_by IS NOT NULL OR (NEW.customer_id IS NULL AND NEW.items IS NULL) THEN
      NEW.order_source := 'ADMIN_MANUAL';
    ELSE
      NEW.order_source := 'APP';
    END IF;
  END IF;

  -- B. Jembatan Status & Pemisahan `issue_status` ('hold' & 'waiting_customer')
  --    Jika aplikasi legacy menulis status = 'hold' atau 'waiting_customer',
  --    salin otomatis ke kolom atribut `issue_status`.
  IF NEW.status IN ('hold', 'waiting_customer') THEN
    NEW.issue_status := NEW.status;
  ELSIF TG_OP = 'UPDATE'
    AND OLD.status IN ('hold', 'waiting_customer')
    AND NEW.status NOT IN ('hold', 'waiting_customer')
    AND (NEW.issue_status IS NOT DISTINCT FROM OLD.issue_status) THEN
    -- Saat order kembali dilanjutkan (misal ke 'processing' / 'delivering' / 'cancelled'), bersihkan issue_status
    NEW.issue_status := NULL;
  END IF;

  -- C. Kanonisasi Nilai Uang (Precedence Arsitektur Data):
  --    1. `total_price` adalah harga barang final dari lapangan/admin (prioritas 1 untuk kode legacy).
  --    2. `total_amount` adalah harga barang estimasi awal saat checkout customer (prioritas 2).
  --    3. `delivery_fee` adalah ongkir/biaya layanan pengantaran.
  v_effective_fee := GREATEST(COALESCE(NEW.delivery_fee, 0), 0);
  NEW.delivery_fee := COALESCE(NEW.delivery_fee, 0);

  IF TG_OP = 'INSERT' THEN
    IF NEW.subtotal_items IS NOT NULL AND NEW.subtotal_items > 0 THEN
      v_effective_subtotal := NEW.subtotal_items;
    ELSE
      v_effective_subtotal := COALESCE(NULLIF(NEW.total_price, 0), NEW.total_amount, 0);
    END IF;
  ELSE
    -- Saat UPDATE: cek apakah kode baru mengubah subtotal_items atau kode lama mengubah total_price/total_amount
    IF NEW.subtotal_items IS DISTINCT FROM OLD.subtotal_items AND NEW.subtotal_items IS NOT NULL THEN
      v_effective_subtotal := NEW.subtotal_items;
    ELSIF (NEW.total_price IS DISTINCT FROM OLD.total_price) OR (NEW.total_amount IS DISTINCT FROM OLD.total_amount) THEN
      v_effective_subtotal := COALESCE(NULLIF(NEW.total_price, 0), NEW.total_amount, 0);
    ELSE
      v_effective_subtotal := COALESCE(
        NULLIF(NEW.subtotal_items, 0),
        NULLIF(NEW.total_price, 0),
        NEW.total_amount,
        0
      );
    END IF;
  END IF;

  v_effective_subtotal := GREATEST(COALESCE(v_effective_subtotal, 0), 0);
  NEW.subtotal_items := v_effective_subtotal;
  NEW.grand_total := v_effective_subtotal + v_effective_fee;

  -- D. Reverse-Sync ke kolom legacy selama masa transisi agar UI lama tetap konsisten
  IF NEW.total_amount IS NULL THEN
    NEW.total_amount := v_effective_subtotal;
  END IF;
  IF NEW.total_price IS NULL AND NEW.status IN ('delivering', 'completed') THEN
    NEW.total_price := v_effective_subtotal;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_hybrid_bridge_before ON public.orders;
CREATE TRIGGER trg_orders_hybrid_bridge_before
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_orders_hybrid_bridge_before();


-- 2.2 Trigger Function: Jembatan Gaib JSONB `orders.items` -> Tabel Relasional `public.order_items`
CREATE OR REPLACE FUNCTION public.fn_orders_sync_jsonb_to_order_items()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_elem jsonb;
  v_raw_prod_id text;
  v_valid_product_id uuid;
  v_custom_name text;
  v_price numeric;
  v_qty integer;
  v_subtotal numeric;
  v_notes text;
  v_variants jsonb;
BEGIN
  -- Cegah infinite loop jika dipicu oleh trigger dari order_items
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;

  -- Hanya jalankan ekstraksi jika INSERT dengan items array, atau UPDATE di mana JSONB items berubah
  IF NEW.items IS NULL OR jsonb_typeof(NEW.items) <> 'array' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND (OLD.items IS NOT DISTINCT FROM NEW.items) THEN
    RETURN NEW;
  END IF;

  -- Jika order sudah punya item yang ditulis langsung ke order_items (bukan hasil auto-sync), jangan timpa
  IF EXISTS (
    SELECT 1 FROM public.order_items
    WHERE order_id = NEW.id AND is_auto_synced = false
  ) THEN
    RETURN NEW;
  END IF;

  -- Bersihkan hasil auto-sync sebelumnya untuk order ini agar idempotent (tidak duplikat saat UPDATE)
  DELETE FROM public.order_items
  WHERE order_id = NEW.id AND is_auto_synced = true;

  -- Ekstrak setiap elemen JSONB array ke baris relasional order_items
  FOR v_elem IN SELECT * FROM jsonb_array_elements(NEW.items)
  LOOP
    IF jsonb_typeof(v_elem) = 'object' THEN
      v_valid_product_id := NULL;
      v_raw_prod_id := COALESCE(v_elem->>'product_id', v_elem->>'id');

      -- Validasi apakah string adalah UUID yang valid DAN terdaftar di tabel products
      IF v_raw_prod_id IS NOT NULL
         AND v_raw_prod_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        SELECT p.id INTO v_valid_product_id
        FROM public.products p
        WHERE p.id = v_raw_prod_id::uuid;
      END IF;

      v_custom_name := COALESCE(
        NULLIF(btrim(v_elem->>'custom_name'), ''),
        NULLIF(btrim(v_elem->>'name'), ''),
        NULLIF(btrim(v_elem->>'product_name'), ''),
        NULLIF(btrim(v_elem->>'title'), ''),
        'Item Pesanan'
      );

      -- Parsing angka secara aman
      BEGIN
        v_price := GREATEST(COALESCE((v_elem->>'price_per_item')::numeric, (v_elem->>'price')::numeric, 0), 0);
      EXCEPTION WHEN OTHERS THEN
        v_price := 0;
      END;

      BEGIN
        v_qty := GREATEST(COALESCE((v_elem->>'quantity')::integer, (v_elem->>'qty')::integer, 1), 1);
      EXCEPTION WHEN OTHERS THEN
        v_qty := 1;
      END;

      BEGIN
        v_subtotal := GREATEST(COALESCE((v_elem->>'subtotal')::numeric, v_price * v_qty), 0);
      EXCEPTION WHEN OTHERS THEN
        v_subtotal := v_price * v_qty;
      END;

      v_notes := COALESCE(v_elem->>'notes', v_elem->>'note');
      v_variants := v_elem->'selected_variants';

      INSERT INTO public.order_items (
        order_id,
        product_id,
        custom_name,
        price_per_item,
        quantity,
        subtotal,
        notes,
        selected_variants,
        is_auto_synced
      ) VALUES (
        NEW.id,
        v_valid_product_id,
        v_custom_name,
        v_price,
        v_qty,
        v_subtotal,
        v_notes,
        v_variants,
        true
      );
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_sync_jsonb_to_order_items ON public.orders;
CREATE TRIGGER trg_orders_sync_jsonb_to_order_items
  AFTER INSERT OR UPDATE OF items ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_orders_sync_jsonb_to_order_items();


-- 2.3 Trigger Function: Recalculate `subtotal_items` & `grand_total` saat `order_items` dimodifikasi langsung
CREATE OR REPLACE FUNCTION public.fn_order_items_recalc_order_totals()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_order_id bigint;
  v_sum_items numeric;
BEGIN
  -- Jika dipicu dari ekstraksi JSONB `orders.items` (depth > 1), jangan timpa balik jika harga lapangan sudah ada
  IF pg_trigger_depth() > 1 THEN
    RETURN NULL;
  END IF;

  v_target_order_id := COALESCE(NEW.order_id, OLD.order_id);

  SELECT COALESCE(SUM(subtotal), 0)
  INTO v_sum_items
  FROM public.order_items
  WHERE order_id = v_target_order_id;

  -- Update subtotal_items dan grand_total pada tabel induk orders
  UPDATE public.orders
  SET
    subtotal_items = CASE
      -- Jika semua order_items memiliki harga 0 (misal Jastip belum dinilai), pertahankan subtotal_items/total_price jika sudah diisi
      WHEN v_sum_items = 0 AND COALESCE(subtotal_items, 0) > 0 THEN subtotal_items
      ELSE v_sum_items
    END,
    grand_total = (
      CASE
        WHEN v_sum_items = 0 AND COALESCE(subtotal_items, 0) > 0 THEN subtotal_items
        ELSE v_sum_items
      END
    ) + COALESCE(delivery_fee, 0)
  WHERE id = v_target_order_id;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_items_recalc_order_totals ON public.order_items;
CREATE TRIGGER trg_order_items_recalc_order_totals
  AFTER INSERT OR UPDATE OR DELETE ON public.order_items
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_order_items_recalc_order_totals();


-- =============================================================================
-- 2.4 BACKFILL DATA EKSISTING (IDEMPOTENT & AMAN UNTUK DATA LAMA)
-- =============================================================================

-- A. Backfill kolom finansial, order_source, dan issue_status pada seluruh baris `orders` yang sudah ada
UPDATE public.orders
SET
  order_source = COALESCE(
    order_source,
    CASE
      WHEN inputted_by IS NOT NULL OR (customer_id IS NULL AND items IS NULL) THEN 'ADMIN_MANUAL'
      ELSE 'APP'
    END
  ),
  issue_status = CASE
    WHEN status IN ('hold', 'waiting_customer') THEN status
    ELSE issue_status
  END,
  delivery_fee = COALESCE(delivery_fee, 0),
  subtotal_items = GREATEST(COALESCE(NULLIF(total_price, 0), total_amount, 0), 0),
  grand_total = GREATEST(COALESCE(NULLIF(total_price, 0), total_amount, 0), 0) + GREATEST(COALESCE(delivery_fee, 0), 0)
WHERE
  order_source IS NULL
  OR grand_total IS NULL
  OR grand_total = 0
  OR (status IN ('hold', 'waiting_customer') AND issue_status IS NULL);

-- B. Backfill ekstraksi `orders.items` JSONB ke `public.order_items` untuk histori pesanan lama
DO $$
DECLARE
  r RECORD;
  v_elem jsonb;
  v_raw_prod_id text;
  v_valid_product_id uuid;
  v_custom_name text;
  v_price numeric;
  v_qty integer;
  v_subtotal numeric;
BEGIN
  FOR r IN
    SELECT o.id, o.items
    FROM public.orders o
    WHERE o.items IS NOT NULL
      AND jsonb_typeof(o.items) = 'array'
      AND NOT EXISTS (
        SELECT 1 FROM public.order_items oi WHERE oi.order_id = o.id
      )
  LOOP
    FOR v_elem IN SELECT * FROM jsonb_array_elements(r.items)
    LOOP
      IF jsonb_typeof(v_elem) = 'object' THEN
        v_valid_product_id := NULL;
        v_raw_prod_id := COALESCE(v_elem->>'product_id', v_elem->>'id');

        IF v_raw_prod_id IS NOT NULL
           AND v_raw_prod_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
          SELECT p.id INTO v_valid_product_id
          FROM public.products p
          WHERE p.id = v_raw_prod_id::uuid;
        END IF;

        v_custom_name := COALESCE(
          NULLIF(btrim(v_elem->>'custom_name'), ''),
          NULLIF(btrim(v_elem->>'name'), ''),
          NULLIF(btrim(v_elem->>'product_name'), ''),
          NULLIF(btrim(v_elem->>'title'), ''),
          'Item Pesanan'
        );

        BEGIN
          v_price := GREATEST(COALESCE((v_elem->>'price_per_item')::numeric, (v_elem->>'price')::numeric, 0), 0);
        EXCEPTION WHEN OTHERS THEN
          v_price := 0;
        END;

        BEGIN
          v_qty := GREATEST(COALESCE((v_elem->>'quantity')::integer, (v_elem->>'qty')::integer, 1), 1);
        EXCEPTION WHEN OTHERS THEN
          v_qty := 1;
        END;

        BEGIN
          v_subtotal := GREATEST(COALESCE((v_elem->>'subtotal')::numeric, v_price * v_qty), 0);
        EXCEPTION WHEN OTHERS THEN
          v_subtotal := v_price * v_qty;
        END;

        INSERT INTO public.order_items (
          order_id,
          product_id,
          custom_name,
          price_per_item,
          quantity,
          subtotal,
          notes,
          selected_variants,
          is_auto_synced
        ) VALUES (
          r.id,
          v_valid_product_id,
          v_custom_name,
          v_price,
          v_qty,
          v_subtotal,
          COALESCE(v_elem->>'notes', v_elem->>'note'),
          v_elem->'selected_variants',
          true
        );
      END IF;
    END LOOP;
  END LOOP;
END
$$;


-- =============================================================================
-- 2.5 RPC ATOMIK BARU UNTUK ORDER MANUAL / JASTIP (SIAP DIPAKAI DI FASE 3)
-- =============================================================================
-- Mendukung pembuatan order manual (dengan atau tanpa merchant_id) beserta
-- rincian barang katalog maupun custom_name (non-katalog) dalam 1 transaksi atomik.

CREATE OR REPLACE FUNCTION public.admin_create_manual_order_v2(
  p_customer_name text,
  p_customer_wa text,
  p_customer_address text,
  p_raw_order_text text,
  p_tipe_layanan text DEFAULT 'Belanja',
  p_status text DEFAULT 'pending',
  p_subtotal_items numeric DEFAULT 0,
  p_delivery_fee numeric DEFAULT 0,
  p_merchant_id uuid DEFAULT NULL,
  p_customer_id uuid DEFAULT NULL,
  p_image_url text DEFAULT NULL,
  p_assigned_courier_id uuid DEFAULT NULL,
  p_dispatched_at timestamptz DEFAULT NULL,
  p_inputted_by text DEFAULT NULL,
  p_items jsonb DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_created_order_id bigint;
  v_elem jsonb;
  v_raw_prod_id text;
  v_valid_product_id uuid;
  v_custom_name text;
  v_price numeric;
  v_qty integer;
  v_subtotal numeric;
BEGIN
  INSERT INTO public.orders (
    customer_id,
    customer_name,
    customer_wa,
    customer_address,
    merchant_id,
    raw_order_text,
    tipe_layanan,
    status,
    order_source,
    subtotal_items,
    delivery_fee,
    grand_total,
    total_price,
    total_amount,
    image_url,
    assigned_courier_id,
    dispatched_at,
    inputted_by,
    items
  )
  VALUES (
    p_customer_id,
    p_customer_name,
    p_customer_wa,
    p_customer_address,
    p_merchant_id,
    p_raw_order_text,
    p_tipe_layanan,
    COALESCE(p_status, 'pending'),
    'ADMIN_MANUAL',
    GREATEST(COALESCE(p_subtotal_items, 0), 0),
    GREATEST(COALESCE(p_delivery_fee, 0), 0),
    GREATEST(COALESCE(p_subtotal_items, 0), 0) + GREATEST(COALESCE(p_delivery_fee, 0), 0),
    GREATEST(COALESCE(p_subtotal_items, 0), 0),
    GREATEST(COALESCE(p_subtotal_items, 0), 0),
    p_image_url,
    p_assigned_courier_id,
    p_dispatched_at,
    p_inputted_by,
    p_items
  )
  RETURNING id INTO v_created_order_id;

  -- Jika p_items dikirim sebagai JSONB array, insert sebagai item eksak (is_auto_synced = false)
  IF p_items IS NOT NULL AND jsonb_typeof(p_items) = 'array' THEN
    DELETE FROM public.order_items WHERE order_id = v_created_order_id;

    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      IF jsonb_typeof(v_elem) = 'object' THEN
        v_valid_product_id := NULL;
        v_raw_prod_id := COALESCE(v_elem->>'product_id', v_elem->>'id');

        IF v_raw_prod_id IS NOT NULL
           AND v_raw_prod_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
          SELECT p.id INTO v_valid_product_id
          FROM public.products p
          WHERE p.id = v_raw_prod_id::uuid;
        END IF;

        v_custom_name := COALESCE(
          NULLIF(btrim(v_elem->>'custom_name'), ''),
          NULLIF(btrim(v_elem->>'name'), ''),
          NULLIF(btrim(v_elem->>'product_name'), ''),
          'Item Manual Jastip'
        );

        v_price := GREATEST(COALESCE((v_elem->>'price_per_item')::numeric, (v_elem->>'price')::numeric, 0), 0);
        v_qty := GREATEST(COALESCE((v_elem->>'quantity')::integer, (v_elem->>'qty')::integer, 1), 1);
        v_subtotal := GREATEST(COALESCE((v_elem->>'subtotal')::numeric, v_price * v_qty), 0);

        INSERT INTO public.order_items (
          order_id,
          product_id,
          custom_name,
          price_per_item,
          quantity,
          subtotal,
          notes,
          selected_variants,
          is_auto_synced
        ) VALUES (
          v_created_order_id,
          v_valid_product_id,
          v_custom_name,
          v_price,
          v_qty,
          v_subtotal,
          COALESCE(v_elem->>'notes', v_elem->>'note'),
          v_elem->'selected_variants',
          false
        );
      END IF;
    END LOOP;
  END IF;

  RETURN v_created_order_id;
END;
$$;

COMMENT ON FUNCTION public.admin_create_manual_order_v2 IS
  'Membuat order manual/Jastip secara atomik (mendukung merchant_id NULL dan custom_name pada order_items).';

COMMIT;


-- =============================================================================
-- LAMPIRAN FASE 4: CLEANUP & DROP LEGACY (JANGAN DIJALANKAN SEKARANG!)
-- =============================================================================
-- Eksekusi blok di bawah ini HANYA SETELAH Fase 3 (Code Update di Aplikasi Internal,
-- Customer App, dan Portal UMKM) selesai 100% dan terverifikasi stabil di produksi.
/*
BEGIN;

-- 1. Hapus Trigger Jembatan Gaib
DROP TRIGGER IF EXISTS trg_orders_sync_jsonb_to_order_items ON public.orders;
DROP FUNCTION IF EXISTS public.fn_orders_sync_jsonb_to_order_items();

-- 2. Normalisasi status legacy yang masih tersisa di kolom status
UPDATE public.orders
SET
  issue_status = CASE
    WHEN status IN ('hold', 'waiting_customer') THEN status
    ELSE issue_status
  END,
  status = CASE
    WHEN status IN ('hold', 'waiting_customer') THEN 'processing'
    WHEN status = 'on_delivery' THEN 'delivering'
    ELSE status
  END
WHERE status IN ('hold', 'waiting_customer', 'on_delivery');

-- 3. Kunci status utama ke 5 lifecycle state kanonis
ALTER TABLE public.orders
  ADD CONSTRAINT orders_canonical_status_check
  CHECK (status IN ('pending', 'processing', 'delivering', 'completed', 'cancelled'));

-- 4. Drop kolom-kolom legacy
ALTER TABLE public.orders
  DROP COLUMN IF EXISTS total_price,
  DROP COLUMN IF EXISTS total_amount,
  DROP COLUMN IF EXISTS items;

COMMIT;
*/