-- Backward-compatible support for editing manual-order customers.
-- Deploy before using the matching internal-app build.

CREATE OR REPLACE FUNCTION public.admin_update_manual_customer(
  p_customer_id uuid,
  p_name text,
  p_phone text,
  p_address text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_phone text := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.auth_id = auth.uid() AND e.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF btrim(COALESCE(p_name, '')) = '' OR length(v_phone) < 8 THEN
    RAISE EXCEPTION 'Customer name and valid WhatsApp are required';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.customers c
    WHERE c.id <> p_customer_id
      AND CASE
        WHEN regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g') LIKE '0%'
          THEN '62' || substr(regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g'), 2)
        ELSE regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g')
      END = v_phone
  ) THEN
    RAISE EXCEPTION 'WhatsApp number already belongs to another customer';
  END IF;
  UPDATE public.customers
  SET name = btrim(p_name), phone = v_phone, address = NULLIF(btrim(COALESCE(p_address, '')), '')
  WHERE id = p_customer_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found'; END IF;
  RETURN jsonb_build_object('id', p_customer_id, 'name', btrim(p_name), 'phone', v_phone, 'address', NULLIF(btrim(COALESCE(p_address, '')), ''));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_manual_order_v3(
  p_customer_id uuid DEFAULT NULL,
  p_customer_name text DEFAULT NULL,
  p_customer_wa text DEFAULT NULL,
  p_customer_address text DEFAULT NULL,
  p_raw_order_text text DEFAULT NULL,
  p_tipe_layanan text DEFAULT 'Belanja',
  p_status text DEFAULT 'pending',
  p_delivery_fee numeric DEFAULT 0,
  p_image_url text DEFAULT NULL,
  p_assigned_courier_id uuid DEFAULT NULL,
  p_dispatched_at timestamptz DEFAULT NULL,
  p_inputted_by text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_customer_id uuid := p_customer_id;
  v_phone text := regexp_replace(COALESCE(p_customer_wa, ''), '\D', '', 'g');
  v_order_id bigint;
  v_customer_match_count integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_id = auth.uid() AND e.role = 'admin') THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF btrim(COALESCE(p_customer_name, '')) = '' OR length(v_phone) < 8 OR btrim(COALESCE(p_raw_order_text, '')) = '' THEN
    RAISE EXCEPTION 'Customer and order details are required';
  END IF;
  IF v_customer_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.customers c
      WHERE c.id = v_customer_id
        AND CASE
          WHEN regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g') LIKE '0%'
            THEN '62' || substr(regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g'), 2)
          ELSE regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g')
        END = v_phone
    ) THEN
      RAISE EXCEPTION 'Selected customer was not found or its WhatsApp number no longer matches';
    END IF;
  ELSE
    SELECT count(*) INTO v_customer_match_count
    FROM public.customers c
    WHERE CASE
      WHEN regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g') LIKE '0%'
        THEN '62' || substr(regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g'), 2)
      ELSE regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g')
    END = v_phone;

    IF v_customer_match_count > 1 THEN
      RAISE EXCEPTION 'More than one customer uses this WhatsApp number. Select the intended customer before creating the order';
    ELSIF v_customer_match_count = 1 THEN
      SELECT c.id INTO v_customer_id
      FROM public.customers c
      WHERE CASE
        WHEN regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g') LIKE '0%'
          THEN '62' || substr(regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g'), 2)
        ELSE regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g')
      END = v_phone;
    ELSE
      INSERT INTO public.customers (name, phone, address)
      VALUES (btrim(p_customer_name), v_phone, NULLIF(btrim(COALESCE(p_customer_address, '')), ''))
      RETURNING id INTO v_customer_id;
    END IF;
  END IF;
  INSERT INTO public.orders (
    customer_id, customer_name, customer_wa, customer_address, raw_order_text,
    tipe_layanan, status, order_source, total_price, total_amount, delivery_fee,
    grand_total, image_url, assigned_courier_id, dispatched_at, inputted_by
  ) VALUES (
    v_customer_id, btrim(p_customer_name), v_phone, p_customer_address, p_raw_order_text,
    p_tipe_layanan, COALESCE(p_status, 'pending')::public.order_status_enum, 'ADMIN_MANUAL', 0, 0,
    GREATEST(COALESCE(p_delivery_fee, 0), 0), GREATEST(COALESCE(p_delivery_fee, 0), 0),
    p_image_url, p_assigned_courier_id, p_dispatched_at, p_inputted_by
  ) RETURNING id INTO v_order_id;
  RETURN v_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_manual_customer(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_manual_customer(uuid, text, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_create_manual_order_v3(uuid, text, text, text, text, text, text, numeric, text, uuid, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_manual_order_v3(uuid, text, text, text, text, text, text, numeric, text, uuid, timestamptz, text) TO authenticated;