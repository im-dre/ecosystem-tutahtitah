import { useState } from 'react';

export default function EarlyClockInReasonModal({ isOpen, onClose, onSubmit, isSubmitting = false }) {
    const [reason, setReason] = useState('');
    if (!isOpen) return null;
    const submit = async (event) => {
        event.preventDefault();
        if (!reason.trim()) return;
        await onSubmit(reason.trim());
        setReason('');
    };
    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <form onSubmit={submit} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-black">Alasan Clock-In Sebelum Jadwal Shift</h2><button type="button" onClick={onClose} className="text-2xl" aria-label="Tutup">&times;</button></div>
            <p className="mb-3 rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-900">Wajib Verifikasi Super Admin. Status Online baru aktif setelah disetujui.</p>
            <textarea required minLength={3} rows={4} value={reason} onChange={(event) => setReason(event.target.value)} className="w-full rounded-xl border p-3 text-sm" placeholder="Contoh: ada pengantaran prioritas pagi..." />
            <button disabled={isSubmitting} className="mt-3 w-full rounded-xl bg-[#004aad] py-3 text-sm font-bold text-white disabled:opacity-50">{isSubmitting ? 'Mengirim...' : 'Kirim Alasan'}</button>
        </form>
    </div>;
}