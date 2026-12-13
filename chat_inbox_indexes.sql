-- Performance-only indexes for chat inbox and message summary queries.
-- No row, policy, RPC, trigger, or UI behavior is changed.
-- Apply during a maintenance window because CREATE INDEX may take a table lock.

CREATE INDEX IF NOT EXISTS idx_chats_participant_inbox_active
  ON public.chats (participant_id, chat_type, updated_at DESC, id DESC)
  WHERE COALESCE(is_deleted_by_participant, false) = false;

CREATE INDEX IF NOT EXISTS idx_messages_chat_latest_participant_active
  ON public.messages (chat_id, created_at DESC)
  WHERE COALESCE(is_deleted_by_participant, false) = false;

CREATE INDEX IF NOT EXISTS idx_messages_chat_unread_participant_active
  ON public.messages (chat_id, sender_id, created_at DESC)
  WHERE COALESCE(is_deleted_by_participant, false) = false
    AND COALESCE(is_read, false) = false;