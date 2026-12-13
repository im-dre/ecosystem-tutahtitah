-- Group billing v2: assignment-scoped entrusted items and canonical customer bill.
-- Additive migration. Legacy single-order billing remains unchanged.
BEGIN;

ALTER TABLE public.order_assignments
  ADD COLUMN IF NOT EXISTS entrusted_items jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS group_bill_snapshot jsonb;

DROP FUNCTION IF EXISTS public.courier_submit_assignment_bill(uuid, numeric, text);
CREATE FUNCTION public.courier_submit_assignment_bill(
  p_assignment_id uuid,
  p_bill_subtotal numeric,
  p_bill_details text,
  p_entrusted_items jsonb DEFAULT '[]'::jsonb
)
RETURNS public.order_assignments
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.order_assignments;
BEGIN
  IF p_bill_subtotal IS NULL OR p_bill_subtotal < 0 THEN RAISE EXCEPTION 'Subtotal tidak boleh negatif'; END IF;
  IF jsonb_typeof(COALESCE(p_entrusted_items, '[]'::jsonb)) <> 'array' THEN RAISE EXCEPTION 'Titipan harus berupa array'; END IF;
  UPDATE public.order_assignments a
  SET bill_subtotal = p_bill_subtotal,
      bill_details = NULLIF(btrim(COALESCE(p_bill_details, '')), ''),
      entrusted_items = COALESCE(p_entrusted_items, '[]'::jsonb),
      status = 'bill_submitted', bill_submitted_at = now(), updated_at = now()
  WHERE a.id = p_assignment_id
    AND a.courier_id = (SELECT e.id FROM public.employees e WHERE e.auth_id = auth.uid() AND e.role = 'courier')
    AND a.status = 'assigned'
  RETURNING a.* INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'Assignment tidak ditemukan atau sudah dikirim'; END IF;
  PERFORM public.recompute_group_bill_ready(v_row.order_id);
  RETURN v_row;
END $$;

CREATE OR REPLACE FUNCTION public.admin_get_group_bill(p_order_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_result jsonb;
BEGIN
  PERFORM public.tt_require_admin(false);
  IF NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.id = p_order_id AND o.is_group_order IS TRUE) THEN
    RAISE EXCEPTION 'Order bukan group order';
  END IF;
  SELECT jsonb_build_object(
    'order_id', p_order_id,
    'ready', NOT EXISTS (SELECT 1 FROM public.order_assignments a WHERE a.order_id = p_order_id AND a.status NOT IN ('bill_submitted','completed','removed')),
    'assignments', COALESCE(jsonb_agg(jsonb_build_object(
      'assignment_id', a.id, 'courier_id', a.courier_id, 'courier_name', e.full_name,
      'status', a.status, 'delivery_fee', a.delivery_fee, 'bill_subtotal', a.bill_subtotal,
      'bill_details', a.bill_details, 'entrusted_items', a.entrusted_items
    ) ORDER BY a.created_at) FILTER (WHERE a.status <> 'removed'), '[]'::jsonb),
    'subtotal', COALESCE(sum(a.bill_subtotal) FILTER (WHERE a.status IN ('bill_submitted','completed')), 0),
    'delivery_fee', COALESCE(sum(a.delivery_fee) FILTER (WHERE a.status <> 'removed'), 0),
    'grand_total', COALESCE(sum(a.bill_subtotal + a.delivery_fee) FILTER (WHERE a.status IN ('bill_submitted','completed')), 0)
  ) INTO v_result
  FROM public.order_assignments a JOIN public.employees e ON e.id = a.courier_id
  WHERE a.order_id = p_order_id;
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION public.admin_send_group_bill(p_order_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_bill jsonb;
BEGIN
  PERFORM public.tt_require_admin(false);
  v_bill := public.admin_get_group_bill(p_order_id);
  IF COALESCE((v_bill->>'ready')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'Belum semua kurir mengirim bill'; END IF;
  UPDATE public.orders SET bill_sent = true, group_bill_sent_at = now(), group_bill_snapshot = v_bill WHERE id = p_order_id AND is_group_order IS TRUE;
  RETURN v_bill;
END $$;

GRANT EXECUTE ON FUNCTION public.courier_submit_assignment_bill(uuid,numeric,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_group_bill(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_send_group_bill(bigint) TO authenticated;

-- History is assignment-scoped so each courier sees only their own group row.
DROP FUNCTION IF EXISTS public.courier_get_my_group_history(text, timestamptz, timestamptz, integer);
CREATE FUNCTION public.courier_get_my_group_history(
  p_search text DEFAULT NULL,
  p_start timestamptz DEFAULT NULL,
  p_end timestamptz DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  assignment_id uuid,
  order_id bigint,
  customer_name text,
  customer_wa text,
  customer_address text,
  tipe_layanan text,
  raw_order_text text,
  assignment_status text,
  order_status text,
  bill_subtotal numeric,
  delivery_fee numeric,
  total_assignment numeric,
  bill_details text,
  entrusted_items jsonb,
  action_time timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id, o.id, o.customer_name, o.customer_wa, o.customer_address,
    o.tipe_layanan, o.raw_order_text, a.status, o.status,
    COALESCE(a.bill_subtotal, 0), COALESCE(a.delivery_fee, 0),
    COALESCE(a.bill_subtotal, 0) + COALESCE(a.delivery_fee, 0), a.bill_details,
    a.entrusted_items,
    COALESCE(a.updated_at, a.created_at)
  FROM public.order_assignments a
  JOIN public.orders o ON o.id = a.order_id
  JOIN public.employees e ON e.id = a.courier_id
  WHERE e.auth_id = auth.uid() AND e.role = 'courier'
    AND o.is_group_order IS TRUE AND o.is_deleted IS NOT TRUE
    AND o.status IN ('completed', 'cancelled') AND a.status <> 'removed'
    AND (p_start IS NULL OR COALESCE(a.updated_at, a.created_at) >= p_start)
    AND (p_end IS NULL OR COALESCE(a.updated_at, a.created_at) <= p_end)
    AND (NULLIF(btrim(p_search), '') IS NULL OR o.customer_name ILIKE '%' || btrim(p_search) || '%' OR o.customer_wa ILIKE '%' || btrim(p_search) || '%')
  ORDER BY COALESCE(a.updated_at, a.created_at) DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
$$;
GRANT EXECUTE ON FUNCTION public.courier_get_my_group_history(text,timestamptz,timestamptz,integer) TO authenticated;
COMMIT;