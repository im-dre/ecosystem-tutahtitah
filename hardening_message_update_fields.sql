-- Hardening pasca-MVP: batasi kolom yang boleh berubah pada UPDATE messages.
-- Backward-compatible dengan client aktif:
--   * participant/customer tetap dapat menandai pesan sebagai terbaca;
--   * customer tetap dapat melakukan soft-delete pesan miliknya;
--   * employee/merchant tetap dapat melakukan soft-delete pesan miliknya.
-- INSERT tidak diubah. Tidak menyentuh public.orders.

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
  v_is_merchant_owner boolean := false;
  v_is_customer boolean := false;
  v_is_employee_participant boolean := false;
  v_is_message_sender boolean := false;
BEGIN
  SELECT c.* INTO v_chat
  FROM public.chats AS c
  WHERE c.id = NEW.chat_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chat tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Identity, room, content, metadata, sender, dan timestamp tidak boleh
    -- dimodifikasi oleh client setelah pesan dibuat.
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.chat_id IS DISTINCT FROM OLD.chat_id
       OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
       OR NEW.sender_type IS DISTINCT FROM OLD.sender_type
       OR NEW.content IS DISTINCT FROM OLD.content
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.metadata IS DISTINCT FROM OLD.metadata
    THEN
      RAISE EXCEPTION 'Konten dan identitas pesan tidak dapat diubah.' USING ERRCODE = '42501';
    END IF;

    -- Actor harus merupakan participant room. Customer diidentifikasi dari
    -- auth.uid() dan employee dari employees.auth_id -> employees.id.
    v_is_customer := auth.uid() = v_chat.customer_id;
    v_employee_id := public.current_employee_id();
    v_is_employee_participant := v_employee_id IS NOT NULL
      AND (v_chat.initiator_id = v_employee_id
        OR v_chat.participant_id = v_employee_id
        OR public.is_admin_employee());
    v_is_merchant_owner := v_chat.chat_type IN
      ('merchant', 'customer_merchant', 'admin_merchant', 'courier_merchant')
      AND EXISTS (
        SELECT 1
        FROM public.merchants AS m
        WHERE m.id = v_chat.participant_id
          AND m.owner_id = auth.uid()
      );

    IF NOT (v_is_customer OR v_is_employee_participant OR v_is_merchant_owner) THEN
      RAISE EXCEPTION 'User bukan participant chat.' USING ERRCODE = '42501';
    END IF;

    -- is_read hanya boleh diubah oleh participant dan tidak boleh dipakai
    -- untuk mengubah status pesan milik actor sendiri menjadi unread/read
    -- secara arbitrer. UPDATE read-status client aktif tetap didukung.
    IF NEW.is_read IS DISTINCT FROM OLD.is_read
       AND NOT (v_is_customer OR v_is_employee_participant OR v_is_merchant_owner)
    THEN
      RAISE EXCEPTION 'Hanya participant chat yang dapat mengubah status terbaca.' USING ERRCODE = '42501';
    END IF;

    -- Soft-delete customer dibatasi ke pesan yang dikirim customer tersebut.
    IF NEW.is_deleted_by_customer IS DISTINCT FROM OLD.is_deleted_by_customer THEN
      IF NOT v_is_customer OR NEW.is_deleted_by_customer IS NOT TRUE THEN
        RAISE EXCEPTION 'Customer hanya dapat melakukan soft-delete pesan miliknya.' USING ERRCODE = '42501';
      END IF;
      v_is_message_sender := OLD.sender_id = auth.uid();
      IF NOT v_is_message_sender THEN
        SELECT COALESCE(cu.auth_id, cu.id) INTO v_real_customer_auth_id
        FROM public.orders AS o
        JOIN public.customers AS cu ON cu.id = o.customer_id
        WHERE o.id = v_chat.order_id;
        v_is_message_sender := OLD.sender_id = v_real_customer_auth_id;
      END IF;
      IF NOT v_is_message_sender THEN
        RAISE EXCEPTION 'Customer hanya dapat melakukan soft-delete pesan miliknya.' USING ERRCODE = '42501';
      END IF;
    END IF;

    -- Soft-delete participant dibatasi ke pesan yang dikirim actor tersebut.
    IF NEW.is_deleted_by_participant IS DISTINCT FROM OLD.is_deleted_by_participant THEN
      IF NEW.is_deleted_by_participant IS NOT TRUE THEN
        RAISE EXCEPTION 'Soft-delete pesan hanya dapat diaktifkan.' USING ERRCODE = '42501';
      END IF;

      IF v_is_employee_participant THEN
        v_is_message_sender := OLD.sender_id = v_employee_id OR OLD.sender_id = auth.uid();
      ELSIF v_is_merchant_owner THEN
        v_is_message_sender := OLD.sender_id = auth.uid()
          OR OLD.sender_id = v_chat.participant_id;
      ELSE
        v_is_message_sender := false;
      END IF;

      IF NOT v_is_message_sender THEN
        RAISE EXCEPTION 'Participant hanya dapat melakukan soft-delete pesan miliknya.' USING ERRCODE = '42501';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  -- Kontrak INSERT existing dipertahankan.
  SELECT e.id INTO v_employee_id
  FROM public.employees AS e
  WHERE e.auth_id = auth.uid()
  LIMIT 1;

  IF v_employee_id IS NOT NULL THEN
    IF NEW.sender_id = auth.uid() THEN NEW.sender_id := v_employee_id; END IF;
    IF NEW.sender_id = v_employee_id
       AND (v_chat.initiator_id = v_employee_id
         OR v_chat.participant_id = v_employee_id
         OR public.is_admin_employee())
    THEN
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.sender_id = v_chat.customer_id THEN RETURN NEW; END IF;

  SELECT COALESCE(cu.auth_id, cu.id) INTO v_real_customer_auth_id
  FROM public.orders AS o
  JOIN public.customers AS cu ON cu.id = o.customer_id
  WHERE o.id = v_chat.order_id;

  IF NEW.sender_id = v_real_customer_auth_id THEN RETURN NEW; END IF;
  IF NEW.sender_id = v_chat.participant_id THEN RETURN NEW; END IF;

  IF v_chat.chat_type IN ('merchant', 'customer_merchant', 'admin_merchant', 'courier_merchant')
     AND EXISTS (
       SELECT 1
       FROM public.merchants AS m
       WHERE m.id = v_chat.participant_id AND m.owner_id = NEW.sender_id
     )
  THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'User bukan customer chat maupun employee terdaftar.' USING ERRCODE = '42501';
END;
$$;

COMMENT ON FUNCTION public.enforce_message_security() IS
  'Validates chat message identity on INSERT and restricts UPDATE to read-status or owner soft-delete fields.';