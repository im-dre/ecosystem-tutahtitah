-- Menyatukan kalkulasi payroll mingguan di backend.
-- Penting: employees.is_fine_exempt hanya membebaskan DENDA telat dan kurang jam.
-- Admin fee, uang kas, dan manual adjustment tidak terpengaruh oleh flag tersebut.

CREATE OR REPLACE FUNCTION public.fn_weekly_payroll_components(
  p_week_start date,
  p_week_end date,
  p_courier_id uuid DEFAULT NULL
)
RETURNS TABLE (
  courier_id uuid,
  completed_orders_count bigint,
  gross_delivery_fee numeric,
  total_attendance_days bigint,
  total_work_minutes bigint,
  total_late_days bigint,
  total_late_minutes bigint,
  total_late_fines numeric,
  total_shortfall_minutes integer,
  total_work_shortfall_fines numeric,
  cash_fund_amount numeric
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH settings AS (
    SELECT
      COALESCE(s.part_time_min_hours_per_week, 20) * 60 AS part_time_target_minutes,
      COALESCE(s.part_time_fine_per_hour, 10000) AS part_time_fine_per_hour
    FROM public.attendance_settings s
    WHERE s.id = 1
  ),
  cash_setting AS (
    SELECT COALESCE(a.kas_share, 0) AS amount
    FROM public.app_settings a
    WHERE a.id = 1
  ),
  order_totals AS (
    SELECT
      o.assigned_courier_id AS courier_id,
      COUNT(o.id) AS completed_orders_count,
      COALESCE(SUM(COALESCE(o.delivery_fee, 0)), 0) AS gross_delivery_fee
    FROM public.orders o
    WHERE o.assigned_courier_id IS NOT NULL
      AND COALESCE(o.is_deleted, false) = false
      AND o.status::text = 'completed'
      AND (o.created_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p_week_start AND p_week_end
    GROUP BY o.assigned_courier_id
  ),
  attendance_totals AS (
    SELECT
      ca.courier_id,
      COUNT(ca.id) AS total_attendance_days,
      COALESCE(SUM(ca.total_work_minutes), 0) AS total_work_minutes,
      COUNT(ca.id) FILTER (WHERE ca.late_minutes > 0) AS total_late_days,
      COALESCE(SUM(ca.late_minutes), 0) AS total_late_minutes,
      COALESCE(SUM(ca.late_fine_amount), 0) AS recorded_late_fines,
      COALESCE(SUM(ca.work_shortfall_minutes), 0)::integer AS recorded_shortfall_minutes,
      COALESCE(SUM(ca.work_shortfall_fine_amount), 0) AS recorded_shortfall_fines
    FROM public.courier_attendances ca
    WHERE ca.attendance_date BETWEEN p_week_start AND p_week_end
    GROUP BY ca.courier_id
  )
  SELECT
    e.id,
    COALESCE(o.completed_orders_count, 0),
    COALESCE(o.gross_delivery_fee, 0),
    COALESCE(a.total_attendance_days, 0),
    COALESCE(a.total_work_minutes, 0),
    COALESCE(a.total_late_days, 0),
    COALESCE(a.total_late_minutes, 0),
    CASE WHEN COALESCE(e.is_fine_exempt, false) THEN 0 ELSE COALESCE(a.recorded_late_fines, 0) END,
    CASE
      WHEN upper(COALESCE(e.default_shift_code, 'PAGI')) = 'PART_TIME'
        THEN GREATEST(s.part_time_target_minutes - COALESCE(a.total_work_minutes, 0), 0)::integer
      ELSE COALESCE(a.recorded_shortfall_minutes, 0)
    END,
    CASE
      WHEN COALESCE(e.is_fine_exempt, false) THEN 0
      WHEN upper(COALESCE(e.default_shift_code, 'PAGI')) = 'PART_TIME' THEN ROUND(
        (GREATEST(s.part_time_target_minutes - COALESCE(a.total_work_minutes, 0), 0)::numeric / 60.0)
        * s.part_time_fine_per_hour,
        0
      )
      ELSE COALESCE(a.recorded_shortfall_fines, 0)
    END,
    COALESCE(c.amount, 0)
  FROM public.employees e
  CROSS JOIN settings s
  CROSS JOIN cash_setting c
  LEFT JOIN order_totals o ON o.courier_id = e.id
  LEFT JOIN attendance_totals a ON a.courier_id = e.id
  WHERE e.role = 'courier'
    AND (p_courier_id IS NULL OR e.id = p_courier_id);
$function$;

CREATE OR REPLACE FUNCTION public.rpc_get_weekly_payroll_summary(
  p_week_start date DEFAULT NULL,
  p_week_end date DEFAULT NULL,
  p_courier_id uuid DEFAULT NULL
)
RETURNS TABLE(courier_id uuid, courier_name text, courier_phone text, default_shift_code text, is_fine_exempt boolean, bank_info text, week_start_date date, week_end_date date, completed_orders_count bigint, gross_delivery_fee numeric, admin_fee_percent numeric, admin_fee_amount numeric, total_attendance_days bigint, total_work_minutes bigint, total_sick_days bigint, total_cuti_days bigint, total_libur_izin_days bigint, total_late_days bigint, total_late_minutes bigint, total_late_fines numeric, total_deduction_to_admin numeric, net_courier_earning numeric, settlement_id uuid, settlement_status text, is_locked boolean, payslip_number text, settled_at timestamptz, paid_at timestamptz, paid_by_name text)
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH period AS (
    SELECT COALESCE(p_week_start, ((now() AT TIME ZONE 'Asia/Jakarta')::date - EXTRACT(DOW FROM (now() AT TIME ZONE 'Asia/Jakarta')::date)::integer)) AS week_start
  ), config AS (
    SELECT week_start, COALESCE(p_week_end, week_start + 6) AS week_end, COALESCE((SELECT weekly_admin_fee_percent FROM public.attendance_settings WHERE id = 1), 10) AS fee_percent FROM period
  ), leaves AS (
    SELECT lr.courier_id,
      COALESCE(SUM(CASE WHEN lower(lr.leave_type) = 'sakit' THEN GREATEST((LEAST(lr.end_date, c.week_end) - GREATEST(lr.start_date, c.week_start)) + 1, 0) ELSE 0 END), 0)::bigint AS sick_days,
      COALESCE(SUM(CASE WHEN lower(lr.leave_type) = 'cuti' THEN GREATEST((LEAST(lr.end_date, c.week_end) - GREATEST(lr.start_date, c.week_start)) + 1, 0) ELSE 0 END), 0)::bigint AS cuti_days,
      COALESCE(SUM(CASE WHEN lower(lr.leave_type) IN ('libur', 'izin') THEN GREATEST((LEAST(lr.end_date, c.week_end) - GREATEST(lr.start_date, c.week_start)) + 1, 0) ELSE 0 END), 0)::bigint AS libur_izin_days
    FROM public.courier_leave_requests lr CROSS JOIN config c
    WHERE lr.status = 'approved' AND lr.start_date <= c.week_end AND lr.end_date >= c.week_start
    GROUP BY lr.courier_id
  )
  SELECT e.id, e.full_name, e.phone, e.default_shift_code, COALESCE(e.is_fine_exempt, false),
    concat_ws(' - ', NULLIF(e.bank_name, ''), NULLIF(e.account_number, '')), c.week_start, c.week_end,
    pc.completed_orders_count, pc.gross_delivery_fee, c.fee_percent,
    ROUND(pc.gross_delivery_fee * (c.fee_percent / 100.0), 0), pc.total_attendance_days, pc.total_work_minutes,
    COALESCE(CASE WHEN s.settlement_status = 'paid' THEN s.total_sick_days END, l.sick_days, 0),
    COALESCE(CASE WHEN s.settlement_status = 'paid' THEN s.total_cuti_days END, l.cuti_days, 0),
    COALESCE(CASE WHEN s.settlement_status = 'paid' THEN s.total_libur_izin_days END, l.libur_izin_days, 0),
    pc.total_late_days, pc.total_late_minutes,
    CASE WHEN s.settlement_status = 'paid' THEN s.total_late_fines ELSE pc.total_late_fines END,
    CASE WHEN s.settlement_status = 'paid' THEN s.total_deduction_amount ELSE ROUND(pc.gross_delivery_fee * (c.fee_percent / 100.0), 0) + pc.cash_fund_amount + pc.total_late_fines + pc.total_work_shortfall_fines + COALESCE(s.manual_adjustment_amount, 0) END,
    CASE WHEN s.settlement_status = 'paid' THEN s.net_courier_earning ELSE pc.gross_delivery_fee - (ROUND(pc.gross_delivery_fee * (c.fee_percent / 100.0), 0) + pc.cash_fund_amount + pc.total_late_fines + pc.total_work_shortfall_fines + COALESCE(s.manual_adjustment_amount, 0)) END,
    s.id, COALESCE(s.settlement_status, 'draft'), COALESCE(s.is_locked, false), s.payslip_number, s.settled_at, s.paid_at, s.paid_by_name
  FROM config c
  JOIN public.employees e ON e.role = 'courier'
  JOIN public.fn_weekly_payroll_components(c.week_start, c.week_end, p_courier_id) pc ON pc.courier_id = e.id
  LEFT JOIN leaves l ON l.courier_id = e.id
  LEFT JOIN public.courier_weekly_settlements s ON s.courier_id = e.id AND s.week_start_date = c.week_start AND s.week_end_date = c.week_end
  WHERE p_courier_id IS NULL OR e.id = p_courier_id
  ORDER BY e.full_name;
$function$;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_finalize_weekly_settlement(p_admin_id uuid, p_week_start date, p_week_end date, p_courier_ids uuid[] DEFAULT NULL, p_notes text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_admin uuid; r record; v_count integer := 0;
BEGIN
  v_admin := public.fn_verify_super_admin(p_admin_id);
  FOR r IN
    SELECT s.*, pc.total_shortfall_minutes, pc.total_work_shortfall_fines, pc.cash_fund_amount
    FROM public.rpc_get_weekly_payroll_summary(p_week_start, p_week_end, NULL) s
    JOIN public.fn_weekly_payroll_components(p_week_start, p_week_end, NULL) pc ON pc.courier_id = s.courier_id
    WHERE (p_courier_ids IS NULL OR s.courier_id = ANY(p_courier_ids)) AND s.settlement_status <> 'paid'
  LOOP
    INSERT INTO public.courier_weekly_settlements (courier_id, week_start_date, week_end_date, completed_orders_count, gross_delivery_fee, admin_fee_percent, admin_fee_amount, cash_fund_amount, total_attendance_days, total_work_minutes, total_sick_days, total_cuti_days, total_libur_izin_days, total_late_days, total_late_minutes, total_late_fines, total_shortfall_minutes, total_work_shortfall_fines, manual_adjustment_notes, total_deduction_amount, net_courier_earning, settlement_status, is_locked, settled_by, settled_at, courier_name_snapshot, courier_phone_snapshot, courier_shift_snapshot, courier_bank_snapshot, updated_at)
    VALUES (r.courier_id, r.week_start_date, r.week_end_date, r.completed_orders_count, r.gross_delivery_fee, r.admin_fee_percent, r.admin_fee_amount, r.cash_fund_amount, r.total_attendance_days, r.total_work_minutes, r.total_sick_days, r.total_cuti_days, r.total_libur_izin_days, r.total_late_days, r.total_late_minutes, r.total_late_fines, r.total_shortfall_minutes, r.total_work_shortfall_fines, p_notes, r.total_deduction_to_admin, r.net_courier_earning, 'settled', false, v_admin, now(), r.courier_name, r.courier_phone, r.default_shift_code, r.bank_info, now())
    ON CONFLICT (courier_id, week_start_date, week_end_date) DO UPDATE SET completed_orders_count = EXCLUDED.completed_orders_count, gross_delivery_fee = EXCLUDED.gross_delivery_fee, admin_fee_percent = EXCLUDED.admin_fee_percent, admin_fee_amount = EXCLUDED.admin_fee_amount, cash_fund_amount = EXCLUDED.cash_fund_amount, total_attendance_days = EXCLUDED.total_attendance_days, total_work_minutes = EXCLUDED.total_work_minutes, total_sick_days = EXCLUDED.total_sick_days, total_cuti_days = EXCLUDED.total_cuti_days, total_libur_izin_days = EXCLUDED.total_libur_izin_days, total_late_days = EXCLUDED.total_late_days, total_late_minutes = EXCLUDED.total_late_minutes, total_late_fines = EXCLUDED.total_late_fines, total_shortfall_minutes = EXCLUDED.total_shortfall_minutes, total_work_shortfall_fines = EXCLUDED.total_work_shortfall_fines, manual_adjustment_notes = COALESCE(EXCLUDED.manual_adjustment_notes, public.courier_weekly_settlements.manual_adjustment_notes), total_deduction_amount = EXCLUDED.total_deduction_amount, net_courier_earning = EXCLUDED.net_courier_earning, settlement_status = 'settled', settled_by = v_admin, settled_at = now(), updated_at = now() WHERE public.courier_weekly_settlements.settlement_status <> 'paid';
    v_count := v_count + 1;
  END LOOP;
  RETURN jsonb_build_object('success', true, 'settled_count', v_count, 'message', format('Berhasil memfinalisasi %s data gaji mingguan kurir.', v_count));
END;
$function$;

CREATE OR REPLACE FUNCTION public.rpc_superadmin_mark_weekly_settlement_paid(p_admin_id uuid, p_week_start date, p_week_end date, p_courier_ids uuid[] DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_admin uuid; v_name text; r record; v_count integer := 0;
BEGIN
  v_admin := public.fn_verify_super_admin(p_admin_id);
  SELECT full_name INTO v_name FROM public.employees WHERE id = v_admin;
  FOR r IN SELECT * FROM public.courier_weekly_settlements WHERE week_start_date = p_week_start AND week_end_date = p_week_end AND settlement_status = 'settled' AND (p_courier_ids IS NULL OR courier_id = ANY(p_courier_ids))
  LOOP
    UPDATE public.courier_weekly_settlements SET settlement_status = 'paid', is_locked = true, payslip_number = COALESCE(payslip_number, 'TT/SLP/' || to_char(week_end_date, 'YYYYMMDD') || '/' || upper(substr(replace(courier_id::text, '-', ''), 1, 4))), paid_at = now(), paid_by = v_admin, paid_by_name = COALESCE(v_name, 'Super Admin TutahTitah'), updated_at = now() WHERE id = r.id;
    v_count := v_count + 1;
  END LOOP;
  IF v_count = 0 THEN RAISE EXCEPTION 'Tidak ada data berstatus Settled yang siap ditandai Paid.'; END IF;
  RETURN jsonb_build_object('success', true, 'paid_count', v_count, 'message', format('Berhasil menerbitkan %s slip gaji kurir.', v_count));
END;
$function$;

-- Sinkronkan settlement terbuka saja. Histori PAID sengaja tidak diubah otomatis.
WITH components AS (
  SELECT s.id, pc.total_shortfall_minutes, pc.total_work_shortfall_fines, pc.cash_fund_amount,
    pc.total_late_fines, pc.gross_delivery_fee,
    ROUND(pc.gross_delivery_fee * (COALESCE(s.admin_fee_percent, 0) / 100.0), 0) AS admin_fee_amount
  FROM public.courier_weekly_settlements s
  JOIN LATERAL public.fn_weekly_payroll_components(s.week_start_date, s.week_end_date, s.courier_id) pc ON true
  WHERE s.settlement_status <> 'paid'
)
UPDATE public.courier_weekly_settlements s
SET total_shortfall_minutes = c.total_shortfall_minutes,
    total_work_shortfall_fines = c.total_work_shortfall_fines,
    cash_fund_amount = c.cash_fund_amount,
    total_late_fines = c.total_late_fines,
    admin_fee_amount = c.admin_fee_amount,
    total_deduction_amount = c.admin_fee_amount + c.cash_fund_amount + c.total_late_fines + c.total_work_shortfall_fines + COALESCE(s.manual_adjustment_amount, 0),
    net_courier_earning = c.gross_delivery_fee - (c.admin_fee_amount + c.cash_fund_amount + c.total_late_fines + c.total_work_shortfall_fines + COALESCE(s.manual_adjustment_amount, 0)),
    updated_at = now()
FROM components c
WHERE s.id = c.id;