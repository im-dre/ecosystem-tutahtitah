-- Jalankan manual di Supabase SQL Editor.
-- Script ini TIDAK dijalankan oleh aplikasi.
-- Tujuan: recalculation batas waktu, keterlambatan, dan denda untuk absensi
-- yang belum masuk settlement paid/locked.

CREATE OR REPLACE FUNCTION public.fn_recalculate_open_attendance_penalties()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_updated integer := 0;
BEGIN
  WITH current_config AS (
    SELECT
      s.fine_per_minute,
      s.grace_period_minutes
    FROM public.attendance_settings s
    WHERE s.id = 1
  ),
  recalculated AS (
    SELECT
      ca.id,
      ca.is_fine_overridden,
      ca.fine_override_reason,
      ca.status AS previous_status,
      upper(ca.shift_code) AS normalized_shift_code,
      sh.max_clock_in_time,
      ((ca.attendance_date::text || ' ' || sh.max_clock_in_time::text)::timestamp AT TIME ZONE 'Asia/Jakarta') AS deadline_at,
      ca.clock_in_at,
      e.is_fine_exempt,
      cc.fine_per_minute,
      cc.grace_period_minutes,
      CASE
        WHEN upper(ca.shift_code) = 'PART_TIME' THEN 0
        WHEN ca.clock_in_at <= ((ca.attendance_date::text || ' ' || sh.max_clock_in_time::text)::timestamp AT TIME ZONE 'Asia/Jakarta')
          + (COALESCE(cc.grace_period_minutes, 0) || ' minutes')::interval THEN 0
        ELSE GREATEST(
          FLOOR(EXTRACT(EPOCH FROM (
            ca.clock_in_at - ((ca.attendance_date::text || ' ' || sh.max_clock_in_time::text)::timestamp AT TIME ZONE 'Asia/Jakarta')
          )) / 60.0)::integer,
          1
        )
      END AS recalculated_late_minutes
    FROM public.courier_attendances ca
    JOIN public.employees e ON e.id = ca.courier_id
    JOIN public.attendance_shifts sh ON upper(sh.shift_code) = upper(ca.shift_code)
    CROSS JOIN current_config cc
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.courier_weekly_settlements cws
      WHERE cws.courier_id = ca.courier_id
        AND ca.attendance_date BETWEEN cws.week_start_date AND cws.week_end_date
        AND (cws.settlement_status = 'paid' OR cws.is_locked = true)
    )
  ),
  updated AS (
    UPDATE public.courier_attendances ca
    SET
      scheduled_max_time = r.max_clock_in_time,
      scheduled_deadline_at = r.deadline_at,
      late_minutes = CASE
        WHEN r.normalized_shift_code = 'PART_TIME' OR r.previous_status = 'excused' THEN 0
        ELSE r.recalculated_late_minutes
      END,
      applied_fine_per_minute = CASE
        WHEN r.normalized_shift_code = 'PART_TIME' OR r.previous_status = 'excused' THEN 0
        ELSE COALESCE(r.fine_per_minute, 500)
      END,
      calculated_fine_amount = CASE
        WHEN r.normalized_shift_code = 'PART_TIME' OR r.previous_status = 'excused' THEN 0
        ELSE r.recalculated_late_minutes * COALESCE(r.fine_per_minute, 500)
      END,
      late_fine_amount = CASE
        WHEN r.normalized_shift_code = 'PART_TIME' OR r.previous_status = 'excused' THEN 0
        WHEN r.is_fine_overridden = true THEN ca.late_fine_amount
        WHEN r.is_fine_exempt = true THEN 0
        ELSE r.recalculated_late_minutes * COALESCE(r.fine_per_minute, 500)
      END,
      status = CASE
        WHEN r.previous_status = 'excused' THEN 'excused'
        WHEN r.normalized_shift_code = 'PART_TIME' THEN 'on_time'
        WHEN r.recalculated_late_minutes > 0 THEN 'late'
        ELSE 'on_time'
      END,
      updated_at = now()
    FROM recalculated r
    WHERE ca.id = r.id
    RETURNING ca.id
  )
  SELECT count(*)::integer INTO v_updated FROM updated;

  RETURN v_updated;
END;
$function$;

COMMENT ON FUNCTION public.fn_recalculate_open_attendance_penalties() IS
'Recalculates open attendance penalties from current shift and attendance settings; excludes paid or locked weekly settlements.';

CREATE OR REPLACE FUNCTION public.rpc_superadmin_update_attendance_config(
  p_admin_id uuid,
  p_fine_per_minute numeric,
  p_weekly_admin_fee_percent numeric,
  p_grace_period_minutes integer,
  p_pagi_max_time time without time zone,
  p_siang_max_time time without time zone,
  p_malam_max_time time without time zone,
  p_part_time_min_hours_per_week numeric DEFAULT NULL::numeric,
  p_part_time_fine_per_hour numeric DEFAULT NULL::numeric,
  p_daily_min_work_hours numeric DEFAULT NULL::numeric,
  p_daily_shortfall_fine_per_hour numeric DEFAULT NULL::numeric,
  p_early_clock_in_threshold_minutes integer DEFAULT NULL::integer,
  p_pagi_min_clock_out_time time without time zone DEFAULT NULL::time,
  p_siang_min_clock_out_time time without time zone DEFAULT NULL::time,
  p_malam_min_clock_out_time time without time zone DEFAULT NULL::time
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_verified_admin uuid;
  v_recalculated_count integer;
BEGIN
  v_verified_admin := public.fn_verify_super_admin(p_admin_id);

  UPDATE public.attendance_settings
  SET
    fine_per_minute = GREATEST(COALESCE(p_fine_per_minute, fine_per_minute, 500), 0),
    weekly_admin_fee_percent = GREATEST(LEAST(COALESCE(p_weekly_admin_fee_percent, weekly_admin_fee_percent, 10), 100), 0),
    grace_period_minutes = GREATEST(COALESCE(p_grace_period_minutes, grace_period_minutes, 0), 0),
    part_time_min_hours_per_week = GREATEST(COALESCE(p_part_time_min_hours_per_week, part_time_min_hours_per_week, 20), 0),
    part_time_fine_per_hour = GREATEST(COALESCE(p_part_time_fine_per_hour, part_time_fine_per_hour, 10000), 0),
    daily_min_work_hours = GREATEST(COALESCE(p_daily_min_work_hours, daily_min_work_hours, 6), 0),
    daily_shortfall_fine_per_hour = GREATEST(COALESCE(p_daily_shortfall_fine_per_hour, daily_shortfall_fine_per_hour, 10000), 0),
    early_clock_in_threshold_minutes = GREATEST(COALESCE(p_early_clock_in_threshold_minutes, early_clock_in_threshold_minutes, 60), 0),
    updated_at = now(),
    updated_by = v_verified_admin
  WHERE id = 1;

  IF p_pagi_max_time IS NOT NULL THEN
    UPDATE public.attendance_shifts
    SET max_clock_in_time = p_pagi_max_time, updated_at = now(), updated_by = v_verified_admin
    WHERE shift_code = 'PAGI';
  END IF;

  IF p_siang_max_time IS NOT NULL THEN
    UPDATE public.attendance_shifts
    SET max_clock_in_time = p_siang_max_time, updated_at = now(), updated_by = v_verified_admin
    WHERE shift_code = 'SIANG';
  END IF;

  IF p_malam_max_time IS NOT NULL THEN
    UPDATE public.attendance_shifts
    SET max_clock_in_time = p_malam_max_time, updated_at = now(), updated_by = v_verified_admin
    WHERE shift_code = 'MALAM';
  END IF;

  IF p_pagi_min_clock_out_time IS NOT NULL THEN
    UPDATE public.attendance_shifts SET min_clock_out_time = p_pagi_min_clock_out_time, updated_at = now(), updated_by = v_verified_admin WHERE shift_code = 'PAGI';
  END IF;
  IF p_siang_min_clock_out_time IS NOT NULL THEN
    UPDATE public.attendance_shifts SET min_clock_out_time = p_siang_min_clock_out_time, updated_at = now(), updated_by = v_verified_admin WHERE shift_code = 'SIANG';
  END IF;
  IF p_malam_min_clock_out_time IS NOT NULL THEN
    UPDATE public.attendance_shifts SET min_clock_out_time = p_malam_min_clock_out_time, updated_at = now(), updated_by = v_verified_admin WHERE shift_code = 'MALAM';
  END IF;

  v_recalculated_count := public.fn_recalculate_open_attendance_penalties();

  RETURN jsonb_build_object(
    'success', true,
    'recalculated_attendance_count', v_recalculated_count,
    'message', 'Pengaturan global disimpan dan absensi yang belum dikunci/paid dihitung ulang.'
  );
END;
$function$;

-- Verifikasi pasca-eksekusi. Jalankan terpisah setelah RPC di atas berhasil.
-- Pastikan absensi yang masih terbuka sudah memakai parameter terbaru.
SELECT
  ca.id,
  ca.courier_id,
  ca.attendance_date,
  ca.shift_code,
  ca.scheduled_max_time,
  ca.scheduled_deadline_at,
  ca.late_minutes,
  ca.applied_fine_per_minute,
  ca.calculated_fine_amount,
  ca.late_fine_amount,
  ca.status
FROM public.courier_attendances ca
WHERE ca.attendance_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
ORDER BY ca.courier_id
LIMIT 200;