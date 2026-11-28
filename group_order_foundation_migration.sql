-- TutahTitah group order foundation.
-- Additive only: legacy single-courier columns and receipt flow remain untouched.
BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS is_group_order boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS group_bill_ready boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS group_bill_sent_at timestamptz;

CREATE TABLE IF NOT EXISTS public.order_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  courier_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  delivery_fee numeric NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'bill_submitted', 'completed', 'cancelled', 'removed')),
  bill_subtotal numeric NOT NULL DEFAULT 0 CHECK (bill_subtotal >= 0),
  bill_details text,
  bill_submitted_at timestamptz,
  removed_at timestamptz,
  removed_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, courier_id)
);

CREATE TABLE IF NOT EXISTS public.business_payment_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (btrim(provider) <> ''),
  account_number text NOT NULL CHECK (btrim(account_number) <> ''),
  account_holder_name text NOT NULL CHECK (btrim(account_holder_name) <> ''),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_assignments_order_id_idx ON public.order_assignments(order_id);
CREATE INDEX IF NOT EXISTS order_assignments_courier_status_idx ON public.order_assignments(courier_id, status);
CREATE INDEX IF NOT EXISTS business_payment_profiles_active_idx ON public.business_payment_profiles(is_active) WHERE is_active;

CREATE OR REPLACE FUNCTION public.tt_require_admin(p_super boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_is_admin boolean; v_is_super boolean;
BEGIN
  SELECT (e.role = 'admin'), COALESCE(e.is_super_admin, false) INTO v_is_admin, v_is_super
  FROM public.employees e WHERE e.auth_id = auth.uid() LIMIT 1;
  IF COALESCE(v_is_admin, false) IS NOT TRUE OR (p_super AND v_is_super IS NOT TRUE) THEN
    RAISE EXCEPTION 'Akses admin tidak valid';
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_create_group_manual_order(
  p_customer_name text, p_customer_wa text, p_customer_address text, p_raw_order_text text,
  p_tipe_layanan text DEFAULT 'Belanja', p_subtotal_items numeric DEFAULT 0,
  p_delivery_fee numeric DEFAULT 0, p_courier_ids uuid[] DEFAULT '{}', p_items jsonb DEFAULT NULL
)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_order_id bigint; v_courier uuid; v_count integer; v_index integer := 0; v_fee numeric;
BEGIN
  PERFORM public.tt_require_admin(false);
  IF COALESCE(array_length(p_courier_ids, 1), 0) < 2 THEN RAISE EXCEPTION 'Group order minimal membutuhkan dua kurir'; END IF;
  IF p_delivery_fee < 0 OR p_subtotal_items < 0 THEN RAISE EXCEPTION 'Nominal tidak boleh negatif'; END IF;
  SELECT count(DISTINCT x) INTO v_count FROM unnest(p_courier_ids) x;
  IF v_count <> array_length(p_courier_ids, 1) THEN RAISE EXCEPTION 'Kurir group tidak boleh duplikat'; END IF;
  IF EXISTS (SELECT 1 FROM public.employees e WHERE e.id = ANY(p_courier_ids) AND e.role <> 'courier')
    OR v_count <> (SELECT count(*) FROM public.employees e WHERE e.id = ANY(p_courier_ids)) THEN
    RAISE EXCEPTION 'Terdapat kurir yang tidak valid';
  END IF;

  INSERT INTO public.orders (customer_name, customer_wa, customer_address, raw_order_text, tipe_layanan,
    status, order_source, subtotal_items, delivery_fee, grand_total, total_price, total_amount,
    is_group_order, items, inputted_by)
  VALUES (p_customer_name, p_customer_wa, p_customer_address, p_raw_order_text, p_tipe_layanan,
    'processing', 'ADMIN_MANUAL', p_subtotal_items, p_delivery_fee, p_subtotal_items + p_delivery_fee,
    p_subtotal_items, p_subtotal_items, true, p_items, auth.uid()::text) RETURNING id INTO v_order_id;

  FOREACH v_courier IN ARRAY p_courier_ids LOOP
    v_index := v_index + 1;
    v_fee := trunc(p_delivery_fee / v_count, 0) + CASE WHEN v_index <= mod(p_delivery_fee::bigint, v_count) THEN 1 ELSE 0 END;
    INSERT INTO public.order_assignments(order_id, courier_id, delivery_fee) VALUES (v_order_id, v_courier, v_fee);
  END LOOP;
  RETURN v_order_id;
END
$$;

CREATE OR REPLACE FUNCTION public.courier_update_assignment_fee(p_assignment_id uuid, p_delivery_fee numeric)
RETURNS public.order_assignments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.order_assignments;
BEGIN
  IF p_delivery_fee < 0 THEN RAISE EXCEPTION 'Ongkir tidak boleh negatif'; END IF;
  UPDATE public.order_assignments a SET delivery_fee = p_delivery_fee, updated_at = now()
  WHERE a.id = p_assignment_id AND a.courier_id = (SELECT id FROM public.employees WHERE auth_id = auth.uid())
    AND a.status = 'assigned' RETURNING a.* INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'Assignment tidak ditemukan atau sudah dikunci'; END IF;
  RETURN v_row;
END
$$;

CREATE OR REPLACE FUNCTION public.courier_submit_assignment_bill(p_assignment_id uuid, p_bill_subtotal numeric, p_bill_details text)
RETURNS public.order_assignments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.order_assignments;
BEGIN
  IF p_bill_subtotal < 0 THEN RAISE EXCEPTION 'Subtotal tidak boleh negatif'; END IF;
  UPDATE public.order_assignments a SET bill_subtotal = p_bill_subtotal, bill_details = p_bill_details,
    status = 'bill_submitted', bill_submitted_at = now(), updated_at = now()
  WHERE a.id = p_assignment_id AND a.courier_id = (SELECT id FROM public.employees WHERE auth_id = auth.uid())
    AND a.status = 'assigned' RETURNING a.* INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'Assignment tidak ditemukan atau sudah dikirim'; END IF;
  UPDATE public.orders o SET group_bill_ready = NOT EXISTS (
    SELECT 1 FROM public.order_assignments a WHERE a.order_id = v_row.order_id AND a.status NOT IN ('bill_submitted','completed','removed')
  ) WHERE o.id = v_row.order_id AND o.is_group_order;
  RETURN v_row;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_remove_group_assignment(p_assignment_id uuid, p_reason text)
RETURNS public.order_assignments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.order_assignments;
BEGIN
  PERFORM public.tt_require_admin(false);
  IF btrim(COALESCE(p_reason, '')) = '' THEN RAISE EXCEPTION 'Alasan penghapusan wajib diisi'; END IF;
  UPDATE public.order_assignments SET status = 'removed', removed_at = now(), removed_reason = p_reason, updated_at = now()
    WHERE id = p_assignment_id AND status NOT IN ('completed','removed') RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'Assignment tidak dapat dihapus'; END IF;
  UPDATE public.orders SET group_bill_ready = NOT EXISTS (
    SELECT 1 FROM public.order_assignments WHERE order_id = v_row.order_id AND status NOT IN ('bill_submitted','completed','removed')
  ) WHERE id = v_row.order_id;
  RETURN v_row;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_get_group_order(p_order_id bigint)
RETURNS TABLE (assignment_id uuid, order_id bigint, courier_id uuid, courier_name text, delivery_fee numeric,
  status text, bill_subtotal numeric, bill_details text, bill_submitted_at timestamptz, payment_profiles jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id, a.order_id, a.courier_id, e.full_name, a.delivery_fee, a.status, a.bill_subtotal,
    a.bill_details, a.bill_submitted_at,
    (SELECT jsonb_agg(jsonb_build_object('provider', p.provider, 'account_number', p.account_number,
      'account_holder_name', p.account_holder_name) ORDER BY p.created_at)
     FROM public.business_payment_profiles p WHERE p.is_active)
  FROM public.order_assignments a JOIN public.employees e ON e.id = a.courier_id
  WHERE a.order_id = p_order_id AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = p_order_id AND o.is_group_order)
    AND EXISTS (SELECT 1 FROM public.employees me WHERE me.auth_id = auth.uid() AND me.role = 'admin')
  ORDER BY a.created_at;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_payment_profile(
  p_id uuid, p_provider text, p_account_number text, p_account_holder_name text, p_is_active boolean
)
RETURNS public.business_payment_profiles LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.business_payment_profiles; v_admin uuid;
BEGIN
  PERFORM public.tt_require_admin(true);
  SELECT id INTO v_admin FROM public.employees WHERE auth_id = auth.uid() LIMIT 1;
  IF p_id IS NULL THEN
    INSERT INTO public.business_payment_profiles(provider, account_number, account_holder_name, is_active, created_by, updated_by)
      VALUES (btrim(p_provider), btrim(p_account_number), btrim(p_account_holder_name), COALESCE(p_is_active, true), v_admin, v_admin)
      RETURNING * INTO v_row;
  ELSE
    UPDATE public.business_payment_profiles SET provider = btrim(p_provider), account_number = btrim(p_account_number),
      account_holder_name = btrim(p_account_holder_name), is_active = COALESCE(p_is_active, true), updated_by = v_admin, updated_at = now()
      WHERE id = p_id RETURNING * INTO v_row;
  END IF;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'Profil pembayaran tidak ditemukan'; END IF;
  RETURN v_row;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_payment_profile(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.tt_require_admin(true);
  DELETE FROM public.business_payment_profiles WHERE id = p_id;
END
$$;

ALTER TABLE public.order_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_payment_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS order_assignments_read ON public.order_assignments;
CREATE POLICY order_assignments_read ON public.order_assignments FOR SELECT TO authenticated USING (
  courier_id = (SELECT id FROM public.employees WHERE auth_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_id = auth.uid() AND e.role = 'admin')
);
DROP POLICY IF EXISTS payment_profiles_read ON public.business_payment_profiles;
CREATE POLICY payment_profiles_read ON public.business_payment_profiles FOR SELECT TO authenticated USING (true);

REVOKE ALL ON FUNCTION public.tt_require_admin(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_group_manual_order(text,text,text,text,text,numeric,numeric,uuid[],jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.courier_update_assignment_fee(uuid,numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.courier_submit_assignment_bill(uuid,numeric,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_group_assignment(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_group_order(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_payment_profile(uuid,text,text,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_payment_profile(uuid) TO authenticated;

COMMIT;