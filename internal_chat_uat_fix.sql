-- Canonical internal-chat RPCs for the current employee identity contract.
-- Frontend clients must not insert chats directly: auth.uid() is mapped to employees.id here.

ALTER TABLE public.chats
  ADD COLUMN IF NOT EXISTS deleted_by_label text,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE FUNCTION public.audit_chat_deletion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.is_deleted_by_customer IS TRUE AND COALESCE(OLD.is_deleted_by_customer, false) IS FALSE THEN
    NEW.deleted_by_label := 'Customer'; NEW.deleted_at := now();
  ELSIF NEW.is_deleted_by_participant IS TRUE AND COALESCE(OLD.is_deleted_by_participant, false) IS FALSE THEN
    IF EXISTS (SELECT 1 FROM public.merchants AS m WHERE m.owner_id = auth.uid() AND m.id = NEW.participant_id) THEN
      NEW.deleted_by_label := 'Mitra';
    ELSE
      NEW.deleted_by_label := 'Employee';
    END IF;
    NEW.deleted_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_chat_deletion ON public.chats;
CREATE TRIGGER trg_audit_chat_deletion BEFORE UPDATE OF is_deleted_by_customer, is_deleted_by_participant ON public.chats FOR EACH ROW EXECUTE FUNCTION public.audit_chat_deletion();

-- Existing trigger masih memakai kontrak legacy employees.user_id/id. Schema aktif
-- menggunakan employees.auth_id, sehingga soft-delete admin ditolak sebelum RPC selesai.
CREATE OR REPLACE FUNCTION public.enforce_chat_security()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_employee boolean := false;
  v_is_merchant boolean := false;
  v_real_customer_auth_id uuid;
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.id = NEW.id
     AND OLD.chat_type = NEW.chat_type
     AND OLD.participant_id IS NOT DISTINCT FROM NEW.participant_id
     AND OLD.initiator_id IS NOT DISTINCT FROM NEW.initiator_id
     AND OLD.customer_id IS NOT DISTINCT FROM NEW.customer_id
     AND OLD.is_deleted_by_participant IS DISTINCT FROM NEW.is_deleted_by_participant
     AND OLD.is_deleted_by_customer IS NOT DISTINCT FROM NEW.is_deleted_by_customer
  THEN
    SELECT EXISTS (
      SELECT 1 FROM public.employees AS e
      WHERE e.auth_id = auth.uid()
    ) INTO v_is_employee;
    IF v_is_employee THEN
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.order_id IS NOT NULL THEN
    SELECT COALESCE(cu.auth_id, cu.id) INTO v_real_customer_auth_id
    FROM public.orders AS o
    JOIN public.customers AS cu ON o.customer_id = cu.id
    WHERE o.id = NEW.order_id;
    IF auth.uid() = v_real_customer_auth_id THEN RETURN NEW; END IF;
  END IF;

  IF auth.uid() = NEW.customer_id THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.employees AS e WHERE e.auth_id = auth.uid() AND e.id = NEW.participant_id) THEN RETURN NEW; END IF;

  IF NEW.chat_type IN ('merchant', 'customer_merchant') THEN
    SELECT EXISTS (
      SELECT 1 FROM public.merchants AS m
      WHERE m.id = NEW.participant_id AND m.owner_id = auth.uid()
    ) INTO v_is_merchant;
    IF v_is_merchant THEN RETURN NEW; END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.employees AS e
    WHERE e.auth_id = auth.uid()
  ) INTO v_is_employee;
  IF v_is_employee THEN RETURN NEW; END IF;

  RAISE EXCEPTION 'Hanya participant internal sah yang dapat mengubah chat.' USING ERRCODE = '42501';
END;
$$;

-- Message sender memakai employees.id; auth.uid() dipetakan di trigger agar
-- sesi admin/kurir tidak ditolak oleh kontrak identity legacy.
CREATE OR REPLACE FUNCTION public.enforce_message_security()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_chat public.chats%ROWTYPE;
  v_employee_id uuid;
  v_real_customer_auth_id uuid;
  v_is_merchant boolean := false;
BEGIN
  SELECT c.* INTO v_chat FROM public.chats AS c WHERE c.id = NEW.chat_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Chat tidak ditemukan.' USING ERRCODE = 'P0002'; END IF;

  -- UPDATE messages dipakai untuk read-status/soft-delete. Jangan validasi
  -- sender_id seperti INSERT; cukup pastikan actor adalah participant room.
  IF TG_OP = 'UPDATE' THEN
    IF auth.uid() = v_chat.customer_id THEN
      RETURN NEW;
    END IF;
    IF public.current_employee_id() IS NOT NULL
       AND (v_chat.initiator_id = public.current_employee_id()
         OR v_chat.participant_id = public.current_employee_id()
         OR public.is_admin_employee())
    THEN
      RETURN NEW;
    END IF;
    IF v_chat.chat_type IN ('merchant', 'customer_merchant', 'admin_merchant', 'courier_merchant')
       AND EXISTS (
         SELECT 1
         FROM public.merchants AS m
         WHERE m.id = v_chat.participant_id
           AND m.owner_id = auth.uid()
       )
    THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'User bukan participant chat.' USING ERRCODE = '42501';
  END IF;

  SELECT e.id INTO v_employee_id FROM public.employees AS e WHERE e.auth_id = auth.uid() LIMIT 1;
  IF v_employee_id IS NOT NULL THEN
    IF NEW.sender_id = auth.uid() THEN NEW.sender_id := v_employee_id; END IF;
    IF NEW.sender_id = v_employee_id AND (v_chat.initiator_id = v_employee_id OR v_chat.participant_id = v_employee_id OR public.is_admin_employee()) THEN RETURN NEW; END IF;
  END IF;
  IF NEW.sender_id = v_chat.customer_id THEN RETURN NEW; END IF;
  SELECT COALESCE(cu.auth_id, cu.id) INTO v_real_customer_auth_id FROM public.orders AS o JOIN public.customers AS cu ON cu.id = o.customer_id WHERE o.id = v_chat.order_id;
  IF NEW.sender_id = v_real_customer_auth_id THEN RETURN NEW; END IF;
  IF NEW.sender_id = v_chat.participant_id THEN RETURN NEW; END IF;
  IF v_chat.chat_type IN ('merchant', 'customer_merchant', 'admin_merchant', 'courier_merchant') THEN
    SELECT EXISTS (SELECT 1 FROM public.merchants AS m WHERE m.id = v_chat.participant_id AND m.owner_id = NEW.sender_id) INTO v_is_merchant;
    IF v_is_merchant THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'User bukan customer chat maupun employee terdaftar.' USING ERRCODE = '42501';
END;
$$;

-- Mark-as-read memakai RPC agar validasi employee selalu menggunakan auth_id -> employees.id.
-- Customer juga hanya boleh menandai pesan lawan bicaranya pada room miliknya.
CREATE OR REPLACE FUNCTION public.rpc_mark_chat_messages_read(p_chat_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_employee_id uuid := public.current_employee_id();
  v_customer_id uuid := auth.uid();
  v_is_customer boolean := false;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.chats AS c
    WHERE c.id = p_chat_id AND c.customer_id = v_customer_id
  ) INTO v_is_customer;

  IF v_is_customer THEN
    UPDATE public.messages AS m
    SET is_read = true
    WHERE m.chat_id = p_chat_id
      AND m.sender_id <> v_customer_id
      AND COALESCE(m.is_read, false) = false;
    RETURN;
  END IF;

  IF v_employee_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.chats AS c
    WHERE c.id = p_chat_id
      AND (c.initiator_id = v_employee_id OR c.participant_id = v_employee_id OR public.is_admin_employee())
  ) THEN
    RAISE EXCEPTION 'Anda bukan participant chat.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.messages AS m
  SET is_read = true
  WHERE m.chat_id = p_chat_id
    AND m.sender_id <> v_employee_id
    AND COALESCE(m.is_read, false) = false;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_mark_chat_messages_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_mark_chat_messages_read(uuid) TO authenticated;

-- Customer tidak membuat chats langsung. Identity selalu diambil dari auth.uid()
-- dan room support dipasangkan ke admin valid, bukan UUID placeholder.
CREATE OR REPLACE FUNCTION public.rpc_get_or_create_customer_support_chat()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_customer_id uuid := auth.uid();
  v_chat_id uuid;
  v_admin_id uuid;
BEGIN
  IF v_customer_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.customers AS c WHERE c.auth_id = v_customer_id
  ) THEN
    RAISE EXCEPTION 'Customer terdaftar tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  SELECT c.id INTO v_chat_id
  FROM public.chats AS c
  WHERE c.chat_type = 'support'
    AND c.customer_id = v_customer_id
    AND COALESCE(c.is_deleted_by_customer, false) = false
    AND COALESCE(c.is_deleted_by_participant, false) = false
  ORDER BY c.updated_at DESC
  LIMIT 1;

  IF v_chat_id IS NOT NULL THEN RETURN v_chat_id; END IF;

  SELECT e.id INTO v_admin_id
  FROM public.employees AS e
  WHERE e.role = 'admin'
  ORDER BY e.created_at ASC
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Admin customer service belum tersedia.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.chats (chat_type, customer_id, participant_id, initiator_id)
  VALUES ('support', v_customer_id, v_admin_id, v_admin_id)
  RETURNING id INTO v_chat_id;

  RETURN v_chat_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_or_create_customer_support_chat() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_get_or_create_customer_support_chat() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_create_internal_chat(
  p_chat_type text,
  p_target_employee_id uuid DEFAULT NULL,
  p_customer_auth_id uuid DEFAULT NULL,
  p_merchant_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_employee_id uuid := public.current_employee_id();
  v_chat_id uuid;
BEGIN
  IF v_employee_id IS NULL THEN
    RAISE EXCEPTION 'Hanya participant internal sah yang dapat mengubah chat.' USING ERRCODE = '42501';
  END IF;

  IF p_chat_type = 'support' THEN
    IF p_customer_auth_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.customers AS c
      WHERE c.auth_id = p_customer_auth_id
    ) THEN
      RAISE EXCEPTION 'Customer terdaftar tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    SELECT c.id INTO v_chat_id
    FROM public.chats AS c
    WHERE c.chat_type = 'support'
      AND c.initiator_id = v_employee_id
      AND c.customer_id = p_customer_auth_id
      AND COALESCE(c.is_deleted_by_participant, false) = false
      AND COALESCE(c.is_deleted_by_customer, false) = false
    LIMIT 1;

    IF v_chat_id IS NULL THEN
      INSERT INTO public.chats (chat_type, customer_id, participant_id, initiator_id)
      VALUES ('support', p_customer_auth_id, v_employee_id, v_employee_id)
      RETURNING id INTO v_chat_id;
    END IF;
  ELSIF p_chat_type = 'employee' THEN
    IF p_target_employee_id IS NULL OR p_target_employee_id = v_employee_id OR NOT EXISTS (
      SELECT 1 FROM public.employees AS e
      WHERE e.id = p_target_employee_id AND e.role IN ('admin', 'courier')
    ) THEN
      RAISE EXCEPTION 'Employee tujuan tidak valid.' USING ERRCODE = 'P0002';
    END IF;

    SELECT c.id INTO v_chat_id
    FROM public.chats AS c
    WHERE c.chat_type = 'employee'
      AND ((c.initiator_id = v_employee_id AND c.participant_id = p_target_employee_id)
        OR (c.initiator_id = p_target_employee_id AND c.participant_id = v_employee_id))
      AND COALESCE(c.is_deleted_by_participant, false) = false
    LIMIT 1;

    IF v_chat_id IS NULL THEN
      INSERT INTO public.chats (chat_type, participant_id, initiator_id)
      VALUES ('employee', p_target_employee_id, v_employee_id)
      RETURNING id INTO v_chat_id;
    END IF;
  ELSIF p_chat_type IN ('admin_merchant', 'courier_merchant') THEN
    IF p_merchant_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.merchants AS m
      WHERE m.id = p_merchant_id AND m.status IN ('approved', 'pending_review')
    ) THEN
      RAISE EXCEPTION 'Mitra terverifikasi tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    SELECT c.id INTO v_chat_id
    FROM public.chats AS c
    WHERE c.chat_type = p_chat_type
      AND c.initiator_id = v_employee_id
      AND c.participant_id = p_merchant_id
      AND COALESCE(c.is_deleted_by_participant, false) = false
    LIMIT 1;

    IF v_chat_id IS NULL THEN
      INSERT INTO public.chats (chat_type, participant_id, initiator_id)
      VALUES (p_chat_type, p_merchant_id, v_employee_id)
      RETURNING id INTO v_chat_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Tipe chat internal tidak valid.' USING ERRCODE = '22023';
  END IF;

  RETURN v_chat_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_internal_chat(text, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_create_internal_chat(text, uuid, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_soft_delete_chat(p_chat_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_employee_id uuid := public.current_employee_id();
BEGIN
  IF v_employee_id IS NULL THEN
    RAISE EXCEPTION 'Hanya employee terautentikasi yang dapat menghapus chat internal.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.chats AS c
  SET is_deleted_by_participant = true, updated_at = now()
  WHERE c.id = p_chat_id
    AND (public.is_admin_employee() OR c.initiator_id = v_employee_id OR c.participant_id = v_employee_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chat tidak ditemukan atau Anda tidak memiliki akses.' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_soft_delete_all_chats()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_employee_id uuid := public.current_employee_id();
BEGIN
  IF v_employee_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.employees AS e WHERE e.auth_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Unauthorized employee' USING ERRCODE = '42501';
  END IF;

  UPDATE public.chats AS c
  SET is_deleted_by_participant = true, updated_at = now()
  WHERE public.is_admin_employee()
     OR c.participant_id = v_employee_id
     OR c.initiator_id = v_employee_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_soft_delete_chat(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_soft_delete_chat(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.rpc_soft_delete_all_chats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_soft_delete_all_chats() TO authenticated;