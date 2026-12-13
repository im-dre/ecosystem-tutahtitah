import { useState } from "react";
import { CheckCircle2, Pencil, Send } from "lucide-react";

const money = (value) => `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export default function CourierGroupAssignmentPanel({ assignment, loading, onUpdateFee, onSubmitBill, updatingFee, submittingBill }) {
    const [fee, setFee] = useState(String(assignment?.delivery_fee ?? ''));
    const [subtotal, setSubtotal] = useState(String(assignment?.bill_subtotal ?? ''));
    const [details, setDetails] = useState(assignment?.bill_details || '');
    const [confirming, setConfirming] = useState(false);

    if (!assignment?.is_group_order) return null;

    const isAssigned = assignment.assignment_status === 'assigned';
    const isSubmitted = assignment.assignment_status === 'bill_submitted';

    const saveFee = async () => {
        const success = await onUpdateFee(assignment.assignment_id, fee);
        if (success) setFee(String(Number(fee)));
    };

    const submitBill = async (event) => {
        event.preventDefault();
        if (!confirming) {
            setConfirming(true);
            return;
        }
        await onSubmitBill(assignment.assignment_id, subtotal, details);
        setConfirming(false);
    };

    return (
        <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-indigo-800">Group order</p>
                    <p className="text-[10px] text-indigo-700">Ongkir bagian lu: <b>{money(assignment.delivery_fee)}</b></p>
                </div>
                <span className={`rounded-full px-2 py-1 text-[9px] font-black uppercase ${isSubmitted ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                    {isSubmitted ? 'Bill terkirim' : assignment.assignment_status}
                </span>
            </div>

            {loading && <p className="mb-2 text-[10px] font-bold text-gray-500">Memperbarui assignment...</p>}

            {isAssigned && (
                <div className="mb-3 rounded-lg border border-indigo-100 bg-white p-2.5">
                    <label className="mb-1 block text-[10px] font-bold text-gray-600">Ongkir bagian lu</label>
                    <div className="flex gap-2">
                        <input type="number" min="0" value={fee} onChange={(event) => setFee(event.target.value)} className="min-w-0 flex-1 rounded-md border border-gray-200 px-2 py-1.5 text-xs font-bold" />
                        <button type="button" onClick={saveFee} disabled={updatingFee} className="flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1.5 text-[10px] font-bold text-white disabled:opacity-50">
                            <Pencil className="h-3 w-3" /> {updatingFee ? 'Menyimpan...' : 'Simpan'}
                        </button>
                    </div>
                </div>
            )}

            {isSubmitted ? (
                <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-2.5 text-[10px] text-emerald-900">
                    <p className="flex items-center gap-1 font-bold"><CheckCircle2 className="h-3.5 w-3.5" /> Bill sudah dikirim ke admin</p>
                    <p className="mt-1">Subtotal: <b>{money(assignment.bill_subtotal)}</b></p>
                    {assignment.bill_details && <p className="mt-1 whitespace-pre-wrap">{assignment.bill_details}</p>}
                </div>
            ) : isAssigned && (
                <form onSubmit={submitBill} className="rounded-lg border border-indigo-100 bg-white p-2.5">
                    <label className="mb-1 block text-[10px] font-bold text-gray-600">Subtotal belanja</label>
                    <input type="number" min="0" required value={subtotal} onChange={(event) => setSubtotal(event.target.value)} className="mb-2 w-full rounded-md border border-gray-200 px-2 py-1.5 text-xs font-bold" placeholder="Contoh: 85000" />
                    <label className="mb-1 block text-[10px] font-bold text-gray-600">Rincian belanja (opsional)</label>
                    <textarea value={details} onChange={(event) => setDetails(event.target.value)} rows={3} className="mb-2 w-full rounded-md border border-gray-200 px-2 py-1.5 text-xs" placeholder="Boleh dikosongkan" />
                    {!confirming ? <button type="submit" disabled={submittingBill} className="flex w-full items-center justify-center gap-1 rounded-md bg-emerald-600 py-2 text-[10px] font-black text-white disabled:opacity-50">
                        <Send className="h-3 w-3" /> {submittingBill ? 'Mengirim bill...' : 'Kirim bill ke admin'}
                    </button> : <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-900"><p className="mb-2 font-bold">Kirim bill group ini ke admin sekarang?</p><div className="flex gap-2"><button type="button" onClick={() => setConfirming(false)} className="flex-1 rounded-md border border-gray-200 bg-white py-1.5 font-bold">Batal</button><button type="button" onClick={() => void submitBill({ preventDefault: () => {} })} disabled={submittingBill} className="flex-1 rounded-md bg-emerald-600 py-1.5 font-bold text-white">Kirim</button></div></div>}
                </form>
            )}
        </div>
    );
}