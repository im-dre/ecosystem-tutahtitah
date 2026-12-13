-- Additive courier access for group-order assignments.
-- Keeps the legacy orders.assigned_courier_id flow untouched.
BEGIN;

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
GRANT EXECUTE ON FUNCTION public.courier_get_my_group_assignments() TO authenticated;

COMMIT;