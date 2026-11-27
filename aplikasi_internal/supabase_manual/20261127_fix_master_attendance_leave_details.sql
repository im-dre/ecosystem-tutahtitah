-- Detail Attendance Master memakai sumber approved leave yang sama dengan summary.
CREATE OR REPLACE FUNCTION public.rpc_superadmin_get_weekly_approved_leaves(
  p_admin_id uuid,
  p_week_start date,
  p_week_end date
)
RETURNS TABLE(
  id uuid,
  courier_id uuid,
  start_date date,
  end_date date,
  leave_type text,
  reason text,
  admin_notes text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.fn_verify_super_admin(p_admin_id);

  RETURN QUERY
  SELECT lr.id, lr.courier_id, lr.start_date, lr.end_date,
    lr.leave_type, lr.reason, lr.admin_notes
  FROM public.courier_leave_requests lr
  WHERE lr.status = 'approved'
    AND lr.start_date <= p_week_end
    AND lr.end_date >= p_week_start
  ORDER BY lr.start_date, lr.courier_id, lr.created_at;
END;
$function$;