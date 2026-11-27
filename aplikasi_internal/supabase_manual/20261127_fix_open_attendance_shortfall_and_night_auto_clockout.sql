-- Sinkronkan kekurangan jam kerja harian untuk attendance yang belum paid/locked.
-- Shift MALAM memakai auto clock-out 01:00 WIB agar telat masuk < 1 jam masih dapat memenuhi target 6 jam.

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
    SELECT fine_per_minute, grace_period_minutes,
      COALESCE(daily_min_work_hours, 6) * 60 AS daily_required_minutes,
      COALESCE(daily_shortfall_fine_per_hour, 10000) AS shortfall_fine_per_hour
    FROM public.attendance_settings
    WHERE id = 1
  ), recalculated AS (
    SELECT ca.id, ca.is_fine_overridden, ca.status AS previous_status,
      upper(ca.shift_code) AS normalized_shift_code, ca.clock_out_at,
      sh.max_clock_in_time,
      ((ca.attendance_date::text || ' ' || sh.max_clock_in_time::text)::timestamp AT TIME ZONE 'Asia/Jakarta') AS deadline_at,
      ca.clock_in_at, ca.total_work_minutes, e.is_fine_exempt,
      cc.fine_per_minute, cc.grace_period_minutes, cc.daily_required_minutes::integer, cc.shortfall_fine_per_hour,
      CASE WHEN upper(ca.shift_code) = 'PART_TIME' THEN 0
        WHEN ca.clock_in_at <= ((ca.attendance_date::text || ' ' || sh.max_clock_in_time::text)::timestamp AT TIME ZONE 'Asia/Jakarta') + (COALESCE(cc.grace_period_minutes, 0) || ' minutes')::interval THEN 0
        ELSE GREATEST(FLOOR(EXTRACT(EPOCH FROM (ca.clock_in_at - ((ca.attendance_date::text || ' ' || sh.max_clock_in_time::text)::timestamp AT TIME ZONE 'Asia/Jakarta'))) / 60.0)::integer, 1)
      END AS recalculated_late_minutes
    FROM public.courier_attendances ca
    JOIN public.employees e ON e.id = ca.courier_id
    JOIN public.attendance_shifts sh ON upper(sh.shift_code) = upper(ca.shift_code)
    CROSS JOIN current_config cc
    WHERE NOT EXISTS (
      SELECT 1 FROM public.courier_weekly_settlements cws
      WHERE cws.courier_id = ca.courier_id
        AND ca.attendance_date BETWEEN cws.week_start_date AND cws.week_end_date
        AND (cws.settlement_status = 'paid' OR cws.is_locked = true)
    )
  ), updated AS (
    UPDATE public.courier_attendances ca
    SET scheduled_max_time = r.max_clock_in_time,
      scheduled_deadline_at = r.deadline_at,
      required_work_minutes = CASE WHEN r.normalized_shift_code = 'PART_TIME' THEN 0 ELSE r.daily_required_minutes END,
      work_shortfall_minutes = CASE WHEN r.clock_out_at IS NULL OR r.normalized_shift_code = 'PART_TIME' THEN 0 ELSE GREATEST(r.daily_required_minutes - r.total_work_minutes, 0) END,
      applied_shortfall_fine_per_hour = CASE WHEN r.normalized_shift_code = 'PART_TIME' THEN 0 ELSE r.shortfall_fine_per_hour END,
      calculated_shortfall_fine_amount = CASE WHEN r.clock_out_at IS NULL OR r.normalized_shift_code = 'PART_TIME' THEN 0 ELSE ROUND((GREATEST(r.daily_required_minutes - r.total_work_minutes, 0)::numeric / 60.0) * r.shortfall_fine_per_hour, 0) END,
      work_shortfall_fine_amount = CASE WHEN r.clock_out_at IS NULL OR r.normalized_shift_code = 'PART_TIME' OR r.is_fine_exempt THEN 0 ELSE ROUND((GREATEST(r.daily_required_minutes - r.total_work_minutes, 0)::numeric / 60.0) * r.shortfall_fine_per_hour, 0) END,
      late_minutes = CASE WHEN r.normalized_shift_code = 'PART_TIME' OR r.previous_status = 'excused' THEN 0 ELSE r.recalculated_late_minutes END,
      applied_fine_per_minute = CASE WHEN r.normalized_shift_code = 'PART_TIME' OR r.previous_status = 'excused' THEN 0 ELSE COALESCE(r.fine_per_minute, 500) END,
      calculated_fine_amount = CASE WHEN r.normalized_shift_code = 'PART_TIME' OR r.previous_status = 'excused' THEN 0 ELSE r.recalculated_late_minutes * COALESCE(r.fine_per_minute, 500) END,
      late_fine_amount = CASE WHEN r.normalized_shift_code = 'PART_TIME' OR r.previous_status = 'excused' THEN 0 WHEN r.is_fine_overridden THEN ca.late_fine_amount WHEN r.is_fine_exempt THEN 0 ELSE r.recalculated_late_minutes * COALESCE(r.fine_per_minute, 500) END,
      status = CASE WHEN r.previous_status = 'excused' THEN 'excused' WHEN r.normalized_shift_code = 'PART_TIME' THEN 'on_time' WHEN r.recalculated_late_minutes > 0 THEN 'late' ELSE 'on_time' END,
      updated_at = now()
    FROM recalculated r
    WHERE ca.id = r.id
    RETURNING ca.id
  ) SELECT count(*) INTO v_updated FROM updated;
  RETURN v_updated;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_auto_clock_out_previous_days()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_default_auto_time time;
  v_closed_count integer := 0;
BEGIN
  SELECT COALESCE(auto_clockout_time, '00:01:00'::time) INTO v_default_auto_time
  FROM public.attendance_settings WHERE id = 1;
  WITH closed_rows AS (
    UPDATE public.courier_attendances ca
    SET clock_out_at = ((ca.attendance_date + 1)::text || ' ' || COALESCE(sh.min_clock_out_time, v_default_auto_time)::text)::timestamp AT TIME ZONE 'Asia/Jakarta',
      is_auto_clocked_out = true,
      total_work_minutes = GREATEST(FLOOR(EXTRACT(EPOCH FROM ((((ca.attendance_date + 1)::text || ' ' || COALESCE(sh.min_clock_out_time, v_default_auto_time)::text)::timestamp AT TIME ZONE 'Asia/Jakarta') - ca.clock_in_at)) / 60.0)::integer, 1),
      updated_at = now()
    FROM public.attendance_shifts sh
    WHERE upper(sh.shift_code) = upper(ca.shift_code)
      AND ca.clock_out_at IS NULL
      AND ca.attendance_date < v_today_wib
      AND ca.status NOT IN ('pending_verification', 'rejected')
    RETURNING ca.id
  ) SELECT count(*) INTO v_closed_count FROM closed_rows;
  IF v_closed_count > 0 THEN PERFORM public.fn_recalculate_open_attendance_penalties(); END IF;
  UPDATE public.employees e SET is_online = false
  WHERE e.role = 'courier' AND e.is_online = true AND e.is_attendance_active = true
    AND NOT EXISTS (SELECT 1 FROM public.courier_attendances ca WHERE ca.courier_id = e.id AND ca.attendance_date = v_today_wib AND ca.clock_out_at IS NULL AND ca.status NOT IN ('pending_verification', 'rejected'));
  RETURN v_closed_count;
END;
$function$;

UPDATE public.attendance_shifts
SET min_clock_out_time = '01:00:00'::time, updated_at = now()
WHERE upper(shift_code) = 'MALAM';

SELECT public.fn_recalculate_open_attendance_penalties();