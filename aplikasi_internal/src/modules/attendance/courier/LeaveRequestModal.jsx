import { useState } from 'react';

export default function LeaveRequestModal({ isOpen, onClose, onSubmit, isSubmitting = false, liburQuota = 1 }) {
    const [form, setForm] = useState({ startDate: '', endDate: '', leaveType: 'cuti', reason: '' });
    if (!isOpen) return null;
    const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
    const submit = async (event) => {
        event.preventDefault();
        await onSubmit(form);
        setForm({ startDate: '', endDate: '', leaveType: 'cuti', reason: '' });
    };
    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#004aad] p-4 text-white">
                <h2 className="font-bold">Ajukan Libur / Cuti</h2>
                <button type="button" onClick={onClose} className="text-2xl" aria-label="Tutup">&times;</button>
            </div>
            <form onSubmit={submit} className="space-y-3 p-5">
                <div className="grid grid-cols-2 gap-3">
                    <label className="text-xs font-bold text-gray-600">Mulai<input required type="date" value={form.startDate} onChange={(e) => update('startDate', e.target.value)} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                    <label className="text-xs font-bold text-gray-600">Selesai<input required type="date" min={form.startDate} value={form.endDate} onChange={(e) => update('endDate', e.target.value)} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                </div>
                <p className="rounded-lg bg-blue-50 p-2 text-xs font-bold text-blue-800">Sisa Jatah Libur Minggu Ini: {liburQuota}x</p><label className="block text-xs font-bold text-gray-600">Jenis<select value={form.leaveType} onChange={(e) => update('leaveType', e.target.value)} className="mt-1 w-full rounded-lg border p-2.5"><option value="cuti">Cuti Situasional</option><option value="sakit">Sakit</option><option value="izin_darurat">Izin Darurat</option><option value="libur" disabled={liburQuota === 0}>Libur Reguler</option></select></label>
                <label className="block text-xs font-bold text-gray-600">Alasan<textarea required rows="3" value={form.reason} onChange={(e) => update('reason', e.target.value)} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                <button disabled={isSubmitting} className="w-full rounded-xl bg-[#004aad] py-3 text-sm font-bold text-white disabled:opacity-50">{isSubmitting ? 'Mengirim...' : 'Kirim Pengajuan'}</button>
            </form>
        </div>
    </div>;
}