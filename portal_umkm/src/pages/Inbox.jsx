import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import useRealtimeChat from '../utils/chat_core/useRealtimeChat';

const CHAT_TYPES = ['merchant', 'customer_merchant', 'admin_merchant', 'courier_merchant'];
const CHAT_COLUMNS = 'id, order_id, chat_type, customer_id, initiator_id, status, is_disabled_by_admin, updated_at, created_at, is_deleted_by_participant';
const SUMMARY_MESSAGE_COLUMNS = 'id, chat_id, sender_id, sender_type, content, metadata, is_read, created_at, is_deleted_by_participant';

const formatDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

const getRoomIdentity = (chat) => {
  if (chat.chat_type === 'admin_merchant') return { name: 'Admin Tutahtitah', subtitle: 'Pesan untuk toko Anda', icon: 'ph-shield-check', tone: 'bg-brand-50 text-brand-600' };
  if (chat.chat_type === 'courier_merchant') return { name: 'Kurir Tutahtitah', subtitle: 'Koordinasi operasional', icon: 'ph-moped', tone: 'bg-orange-50 text-orange-600' };
  return { name: 'Pelanggan', subtitle: chat.order_id ? `Pesanan #${chat.order_id}` : 'Chat pesanan', icon: 'ph-user-circle', tone: 'bg-green-50 text-green-600' };
};

const isOrderChat = (chat) => ['merchant', 'customer_merchant'].includes(chat?.chat_type);

export default function Inbox() {
  const { user, merchant } = useAuth();
  const [chats, setChats] = useState([]);
  const [messagesByChat, setMessagesByChat] = useState({});
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [messageText, setMessageText] = useState('');
  const [isSending, setIsSending] = useState(false);

  const selectedChat = useMemo(
    () => chats.find((chat) => chat.id === selectedChatId) || null,
    [chats, selectedChatId],
  );
  const { messages, isLoading: isLoadingMessages, addOptimisticMessage, removeMessage } = useRealtimeChat({
    supabase,
    chatId: selectedChat?.id,
    defaultSenderName: merchant?.name || 'UMKM',
    enabled: Boolean(selectedChat?.id),
  });

  const loadInbox = useCallback(async () => {
    if (!merchant?.id) {
      setChats([]);
      setMessagesByChat({});
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const { data: chatData, error: chatError } = await supabase
      .from('chats')
      .select(CHAT_COLUMNS)
      .eq('participant_id', merchant.id)
      .in('chat_type', CHAT_TYPES)
      .or('is_deleted_by_participant.is.null,is_deleted_by_participant.eq.false')
      .order('updated_at', { ascending: false })
      .limit(100);

    if (chatError) {
      console.error('Gagal memuat inbox merchant:', chatError);
      toast.error('Gagal memuat inbox. Coba lagi ya.');
      setIsLoading(false);
      return;
    }

    const safeChats = chatData || [];
    setChats(safeChats);
    if (!selectedChatId && safeChats[0]?.id) setSelectedChatId(safeChats[0].id);

    const chatIds = safeChats.map((chat) => chat.id);
    if (chatIds.length === 0) {
      setMessagesByChat({});
      setIsLoading(false);
      return;
    }

    const { data: messageData, error: messageError } = await supabase
      .from('messages')
      .select(SUMMARY_MESSAGE_COLUMNS)
      .in('chat_id', chatIds)
      .or('is_deleted_by_participant.is.null,is_deleted_by_participant.eq.false')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (messageError) {
      console.error('Gagal memuat ringkasan pesan merchant:', messageError);
      setMessagesByChat({});
    } else {
      const nextMessages = {};
      (messageData || []).forEach((message) => {
        if (!nextMessages[message.chat_id]) nextMessages[message.chat_id] = [];
        nextMessages[message.chat_id].push(message);
      });
      setMessagesByChat(nextMessages);
    }
    setIsLoading(false);
  }, [merchant?.id, selectedChatId]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    if (!merchant?.id) return undefined;

    const channel = supabase
      .channel(`merchant-inbox-${merchant.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'chats', filter: `participant_id=eq.${merchant.id}`,
      }, () => { void loadInbox(); })
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'messages',
      }, (payload) => {
        if (chats.some((chat) => chat.id === payload.new?.chat_id)) void loadInbox();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [chats, loadInbox, merchant?.id]);

  useEffect(() => {
    if (!selectedChat?.id || !user?.id) return;
    const markAsRead = async () => {
      const { error } = await supabase
        .from('messages')
        .update({ is_read: true })
        .eq('chat_id', selectedChat.id)
        .neq('sender_id', user.id)
        .eq('is_read', false);
      if (error) console.error('Gagal menandai pesan inbox sudah dibaca:', error);
    };
    void markAsRead();
  }, [selectedChat?.id, user?.id]);

  const selectChat = (chatId) => {
    setSelectedChatId(chatId);
  };

  const handleSend = async (event) => {
    event.preventDefault();
    const content = messageText.trim();
    if (!content || !selectedChat || !user?.id || isSending) return;

    setIsSending(true);
    const temporaryId = `optimistic-${crypto.randomUUID()}`;
    addOptimisticMessage({
      id: temporaryId,
      chat_id: selectedChat.id,
      sender_id: user.id,
      sender_type: 'merchant',
      sender_name: merchant?.name || 'UMKM',
      content,
      created_at: new Date().toISOString(),
      metadata: { sender_name: merchant?.name || 'UMKM' },
    });
    setMessageText('');

    let error;
    if (isOrderChat(selectedChat)) {
      ({ error } = await supabase.rpc('send_order_chat_message', {
        p_order_id: selectedChat.order_id,
        p_chat_type: 'customer_merchant',
        p_sender_type: 'merchant',
        p_content: content,
        p_metadata: null,
      }));
    } else {
      ({ error } = await supabase
        .from('messages')
        .insert({
          chat_id: selectedChat.id,
          sender_id: user.id,
          sender_type: 'merchant',
          content,
          metadata: { sender_name: merchant?.name || 'UMKM' },
        }));
    }

    if (error) {
      console.error('Gagal mengirim pesan inbox merchant:', error);
      removeMessage(temporaryId);
      setMessageText(content);
      toast.error('Pesan gagal dikirim. Coba lagi ya.');
    } else {
      removeMessage(temporaryId);
      void loadInbox();
    }
    setIsSending(false);
  };

  const isClosed = Boolean(selectedChat?.is_disabled_by_admin) || selectedChat?.status === 'closed';

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col p-4 md:p-8">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-gray-900">Pesan</h2>
          <p className="mt-1 text-sm text-gray-500">Pesan dari pelanggan, admin, dan kurir Tutahtitah.</p>
        </div>
        <button type="button" onClick={() => void loadInbox()} disabled={isLoading} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 transition hover:bg-gray-50 disabled:opacity-60">
          <i className={`ph ph-arrows-clockwise mr-1 ${isLoading ? 'animate-spin' : ''}`} />Muat ulang
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm md:grid md:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={`${selectedChat ? 'hidden md:block' : 'block'} min-h-0 overflow-y-auto border-r border-gray-100`}>
          {isLoading ? <p className="p-8 text-center text-sm text-gray-400">Memuat percakapan...</p> : chats.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400"><i className="ph ph-chat-circle-dots mb-2 block text-3xl" />Belum ada pesan masuk.</div>
          ) : chats.map((chat) => {
            const room = getRoomIdentity(chat);
            const roomMessages = messagesByChat[chat.id] || [];
            const lastMessage = roomMessages[0];
            const unreadCount = roomMessages.filter((message) => !message.is_read && message.sender_id !== user?.id).length;
            return (
              <button key={chat.id} type="button" onClick={() => selectChat(chat.id)} className={`flex w-full gap-3 border-b border-gray-50 p-4 text-left transition hover:bg-gray-50 ${selectedChatId === chat.id ? 'bg-brand-50/70' : ''}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${room.tone}`}><i className={`ph-fill ${room.icon} text-lg`} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-black text-gray-800">{room.name}</span><span className="shrink-0 text-[10px] text-gray-400">{formatDateTime(lastMessage?.created_at || chat.updated_at)}</span></span>
                  <span className="mt-0.5 block truncate text-xs font-medium text-gray-500">{lastMessage?.content || room.subtitle}</span>
                  <span className="mt-1 flex items-center justify-between gap-2 text-[10px] font-bold text-gray-400"><span>{room.subtitle}</span>{unreadCount > 0 && <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}</span>
                </span>
              </button>
            );
          })}
        </aside>

        <section className={`${selectedChat ? 'flex' : 'hidden md:flex'} min-h-0 flex-col`}>
          {!selectedChat ? <div className="m-auto text-center text-sm text-gray-400"><i className="ph ph-chat-centered-text mb-3 block text-5xl" />Pilih percakapan untuk membaca pesan.</div> : <>
            {(() => { const room = getRoomIdentity(selectedChat); return <header className="flex items-center gap-3 border-b border-gray-100 p-4"><button type="button" onClick={() => setSelectedChatId(null)} className="md:hidden text-gray-500"><i className="ph ph-arrow-left text-xl" /></button><span className={`flex h-10 w-10 items-center justify-center rounded-full ${room.tone}`}><i className={`ph-fill ${room.icon} text-lg`} /></span><span><h3 className="text-sm font-black text-gray-900">{room.name}</h3><p className="text-xs text-gray-500">{room.subtitle}</p></span></header>; })()}
            <div className="custom-scroll min-h-0 flex-1 space-y-3 overflow-y-auto bg-gray-50 p-4">
              {isLoadingMessages ? <p className="pt-16 text-center text-sm text-gray-400">Memuat pesan...</p> : messages.length === 0 ? <p className="pt-16 text-center text-sm text-gray-400">Belum ada pesan dalam percakapan ini.</p> : messages.map((message) => {
                const isMine = message.sender_id === user?.id || message.sender_type === 'merchant';
                return <div key={message.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm ${isMine ? 'rounded-br-md bg-brand-500 text-white' : 'rounded-bl-md bg-white text-gray-800'}`}><p className="break-words leading-relaxed">{message.content}</p><p className={`mt-1 text-[10px] ${isMine ? 'text-white/70' : 'text-gray-400'}`}>{message.sender_name} · {formatDateTime(message.created_at)}</p></div></div>;
              })}
            </div>
            {isClosed ? <p className="border-t border-gray-100 p-4 text-center text-sm italic text-gray-400">Percakapan ini telah ditutup.</p> : <form onSubmit={handleSend} className="flex gap-2 border-t border-gray-100 p-3"><input value={messageText} onChange={(event) => setMessageText(event.target.value)} maxLength={1000} disabled={isSending} placeholder="Tulis balasan..." className="min-w-0 flex-1 rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-gray-100" /><button type="submit" disabled={!messageText.trim() || isSending} className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-600 disabled:bg-gray-300">{isSending ? '...' : 'Kirim'}</button></form>}
          </>}
        </section>
      </div>
    </div>
  );
}