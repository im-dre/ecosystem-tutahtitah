import { useState } from 'react';

export default function RollbackLeaveDateModal({ isOpen, leave, courierName, isSubmitting = false, onClose, onSubmit }) {
    const [rollbackDate, setRollbackDate] = useState(() => leave?.start_date || '');
    const [notes, setNotes] = useState('');

    if (!isOpen || !leave) return null;

    const submit = async (event) => {
        event.preventDefault();
        if (!rollbackDate || !notes.trim() || isSubmitting) return;
        await onSubmit({ rollbackDate, notes: notes.trim() });
    };

    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="rollback-leave-title">
        <form onSubmit={submit} className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="bg-amber-500 p-4 text-white">
                <h2 id="rollback-leave-title" className="font-black">Rollback Cuti per Tanggal</h2>
                <p className="mt-1 text-xs text-amber-50">Tanggal terpilih akan kembali ke status Pending untuk direview ulang.</p>
            </div>
            <div className="space-y-4 p-5">
                <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-black">{courierName}</p>
                    <p className="mt-1">Rentang approved: {leave.start_date} s/d {leave.end_date}</p>
                    <p className="mt-2">Tanggal sebelum dan sesudah pilihan tetap Approved. Rollback ditolak otomatis bila periode sudah Paid atau dikunci.</p>
                </div>
                <label className="block text-xs font-bold text-gray-700">Tanggal yang di-rollback
                    <input required type="date" min={leave.start_date} max={leave.end_date} value={rollbackDate} onChange={(event) => setRollbackDate(event.target.value)} className="mt-1 w-full rounded-xl border p-3 text-sm" />
                </label>
                <label className="block text-xs font-bold text-gray-700">Alasan rollback
                    <textarea required rows="3" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Contoh: Kurir batal mengambil cuti pada tanggal ini." className="mt-1 w-full rounded-xl border p-3 text-sm" />
                </label>
                <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-xl border py-3 text-sm font-bold disabled:opacity-50">Batal</button>
                    <button disabled={isSubmitting || !rollbackDate || !notes.trim()} className="rounded-xl bg-amber-500 py-3 text-sm font-black text-white disabled:opacity-50">{isSubmitting ? 'Memproses...' : 'Konfirmasi Rollback'}</button>
                </div>
            </div>
        </form>
    </div>;
}