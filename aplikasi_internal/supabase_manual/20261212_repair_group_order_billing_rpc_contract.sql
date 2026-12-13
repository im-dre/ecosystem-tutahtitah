-- Repair the group-order RPC contract without changing existing order or assignment data.
-- Production already has billing v2 columns and submit/bill RPCs; this migration only fills
-- the active-assignment payload and the missing assignment-scoped courier history RPC.
BEGIN;

-- PostgreSQL requires a drop/recreate when the TABLE return shape changes.
-- Both statements stay inside this transaction, so no partial schema is committed.
DROP FUNCTION IF EXISTS public.courier_get_my_group_assignments();
CREATE FUNCTION public.courier_get_my_group_assignments()
RETURNS TABLE (
  assignment_id uuid,
  order_id bigint,
  courier_id uuid,
  delivery_fee numeric,
  assignment_status text,
  bill_subtotal numeric,
  bill_details text,
  bill_submitted_at timestamptz,
  assignment_created_at timestamptz,
  assignment_updated_at timestamptz,
  order_status text,
  is_group_order boolean,
  group_bill_ready boolean,
  customer_name text,
  customer_wa text,
  customer_address text,
  raw_order_text text,
  tipe_layanan text,
  image_url text,
  order_created_at timestamptz,
  failed_couriers jsonb,
  inputted_by text,
  entrusted_items jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    a.id,
    a.order_id,
    a.courier_id,
    a.delivery_fee,
    a.status,
    a.bill_subtotal,
    a.bill_details,
    a.bill_submitted_at,
    a.created_at,
    a.updated_at,
    o.status,
    o.is_group_order,
    o.group_bill_ready,
    o.customer_name,
    o.customer_wa,
    o.customer_address,
    o.raw_order_text,
    o.tipe_layanan,
    o.image_url,
    o.created_at,
    o.failed_couriers,
    o.inputted_by,
    a.entrusted_items
  FROM public.order_assignments a
  JOIN public.orders o ON o.id = a.order_id
  JOIN public.employees e ON e.id = a.courier_id
  WHERE e.auth_id = auth.uid()
    AND e.role = 'courier'
    AND o.is_group_order IS TRUE
    AND o.is_deleted IS NOT TRUE
    AND o.status IN ('processing', 'hold', 'waiting_customer', 'delivering')
    AND a.status IN ('assigned', 'bill_submitted')
  ORDER BY a.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.courier_get_my_group_assignments() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.courier_get_my_group_assignments() FROM anon;
GRANT EXECUTE ON FUNCTION public.courier_get_my_group_assignments() TO authenticated;

CREATE OR REPLACE FUNCTION public.courier_get_my_group_history(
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
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    a.id,
    o.id,
    o.customer_name,
    o.customer_wa,
    o.customer_address,
    o.tipe_layanan,
    o.raw_order_text,
    a.status,
    o.status,
    COALESCE(a.bill_subtotal, 0),
    COALESCE(a.delivery_fee, 0),
    COALESCE(a.bill_subtotal, 0) + COALESCE(a.delivery_fee, 0),
    a.bill_details,
    a.entrusted_items,
    COALESCE(a.updated_at, a.created_at)
  FROM public.order_assignments a
  JOIN public.orders o ON o.id = a.order_id
  JOIN public.employees e ON e.id = a.courier_id
  WHERE e.auth_id = auth.uid()
    AND e.role = 'courier'
    AND o.is_group_order IS TRUE
    AND o.is_deleted IS NOT TRUE
    AND o.status IN ('completed', 'cancelled')
    AND a.status <> 'removed'
    AND (p_start IS NULL OR COALESCE(a.updated_at, a.created_at) >= p_start)
    AND (p_end IS NULL OR COALESCE(a.updated_at, a.created_at) <= p_end)
    AND (
      NULLIF(btrim(p_search), '') IS NULL
      OR o.customer_name ILIKE '%' || btrim(p_search) || '%'
      OR o.customer_wa ILIKE '%' || btrim(p_search) || '%'
    )
  ORDER BY COALESCE(a.updated_at, a.created_at) DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
$$;

REVOKE ALL ON FUNCTION public.courier_get_my_group_history(text, timestamptz, timestamptz, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.courier_get_my_group_history(text, timestamptz, timestamptz, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.courier_get_my_group_history(text, timestamptz, timestamptz, integer) TO authenticated;

COMMIT;