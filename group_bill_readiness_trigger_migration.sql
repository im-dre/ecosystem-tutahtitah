-- Keep group_bill_ready consistent for every assignment lifecycle mutation.
BEGIN;

CREATE OR REPLACE FUNCTION public.recompute_group_bill_ready(p_order_id bigint)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.orders o
  SET group_bill_ready = NOT EXISTS (
    SELECT 1
    FROM public.order_assignments a
    WHERE a.order_id = p_order_id
      AND a.status NOT IN ('bill_submitted', 'completed', 'removed')
  )
  WHERE o.id = p_order_id
    AND o.is_group_order IS TRUE;
$$;

CREATE OR REPLACE FUNCTION public.trg_recompute_group_bill_ready()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_group_bill_ready(OLD.order_id);
    RETURN OLD;
  END IF;

  PERFORM public.recompute_group_bill_ready(NEW.order_id);
  IF TG_OP = 'UPDATE' AND OLD.order_id IS DISTINCT FROM NEW.order_id THEN
    PERFORM public.recompute_group_bill_ready(OLD.order_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS order_assignments_group_bill_ready_trigger ON public.order_assignments;
CREATE TRIGGER order_assignments_group_bill_ready_trigger
AFTER INSERT OR UPDATE OF order_id, status, bill_subtotal, bill_details, bill_submitted_at OR DELETE
ON public.order_assignments
FOR EACH ROW
EXECUTE FUNCTION public.trg_recompute_group_bill_ready();

REVOKE ALL ON FUNCTION public.recompute_group_bill_ready(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.trg_recompute_group_bill_ready() FROM PUBLIC;

COMMIT;