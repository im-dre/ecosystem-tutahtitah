import { useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";

const money = (value) => `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export default function GroupAssignmentPanel({ order, assignments, loading, onRefresh, onRemove }) {
    const [removingId, setRemovingId] = useState(null);
    const [pendingRemoval, setPendingRemoval] = useState(null);
    const [reason, setReason] = useState('');

    if (!order?.is_group_order) return null;

    const activeAssignments = (assignments || []).filter(item => item.status !== 'removed');
    const readyCount = activeAssignments.filter(item => ['bill_submitted', 'completed'].includes(item.status)).length;
    const subtotal = activeAssignments.reduce((sum, item) => sum + (['bill_submitted', 'completed'].includes(item.status) ? Number(item.bill_subtotal || 0) : 0), 0);
    const deliveryFee = activeAssignments.reduce((sum, item) => sum + Number(item.delivery_fee || 0), 0);
    const grandTotal = subtotal + deliveryFee;

    const handleRemove = async (assignment, removalReason) => {
        if (!removalReason?.trim()) return;
        setRemovingId(assignment.assignment_id);
        try {
            await onRemove(assignment.assignment_id, removalReason.trim());
        } finally {
            setRemovingId(null);
        }
    };

    return (
        <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
            <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-indigo-800">Group assignment</p>
                    <p className="text-[10px] text-indigo-700">{readyCount}/{activeAssignments.length} kurir sudah kirim tagihan</p>
                </div>
                <button type="button" onClick={onRefresh} disabled={loading} className="rounded-lg border border-indigo-200 bg-white p-2 text-indigo-700 disabled:opacity-50" title="Refresh assignment">
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
            </div>
            <div className="mb-3 grid grid-cols-3 gap-1.5 text-[10px]">
                <div className="rounded-md bg-white p-2"><span className="block text-gray-500">Subtotal</span><b>{money(subtotal)}</b></div>
                <div className="rounded-md bg-white p-2"><span className="block text-gray-500">Total ongkir</span><b>{money(deliveryFee)}</b></div>
                <div className="rounded-md bg-indigo-600 p-2 text-white"><span className="block text-indigo-100">Grand total</span><b>{money(grandTotal)}</b></div>
            </div>

            {loading && <p className="py-3 text-center text-[10px] font-bold text-gray-500">Memuat assignment...</p>}
            {!loading && activeAssignments.length === 0 && <p className="py-3 text-center text-[10px] font-bold text-gray-500">Belum ada assignment aktif.</p>}
            {!loading && activeAssignments.map(assignment => (
                <div key={assignment.assignment_id} className="mb-2 rounded-lg border border-indigo-100 bg-white p-2.5 last:mb-0">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <p className="text-xs font-bold text-gray-900">{assignment.courier_name || 'Kurir'}</p>
                            <p className="text-[10px] text-gray-500">Ongkir: <span className="font-bold text-orange-600">{money(assignment.delivery_fee)}</span></p>
                        </div>
                        <span className={`rounded-full px-2 py-1 text-[9px] font-black uppercase ${assignment.status === 'bill_submitted' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                            {assignment.status === 'bill_submitted' ? 'Tagihan masuk' : assignment.status}
                        </span>
                    </div>
                    {assignment.status === 'bill_submitted' && (
                        <div className="mt-2 rounded-md bg-emerald-50 p-2 text-[10px] text-emerald-900">
                            <p>Subtotal: <b>{money(assignment.bill_subtotal)}</b></p>
                            {assignment.bill_details && <p className="mt-1 whitespace-pre-wrap">{assignment.bill_details}</p>}
                        </div>
                    )}
                    {!['completed', 'removed'].includes(assignment.status) && (
                        <button type="button" onClick={() => { setPendingRemoval(assignment); setReason(''); }} disabled={removingId === assignment.assignment_id} className="mt-2 flex w-full items-center justify-center gap-1 rounded-md border border-red-200 bg-red-50 py-1.5 text-[10px] font-bold text-red-600 disabled:opacity-50">
                            <Trash2 className="h-3 w-3" /> {removingId === assignment.assignment_id ? 'Menghapus...' : 'Hapus assignment'}
                        </button>
                    )}
                </div>
            ))}
            {pendingRemoval && <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5"><p className="mb-1 text-[10px] font-bold text-red-800">Alasan menghapus assignment {pendingRemoval.courier_name || 'kurir'}</p><textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} className="mb-2 w-full rounded-md border border-red-200 bg-white px-2 py-1.5 text-xs" placeholder="Tulis alasan..." /><div className="flex gap-2"><button type="button" onClick={() => setPendingRemoval(null)} className="flex-1 rounded-md border border-gray-200 bg-white py-1.5 text-[10px] font-bold">Batal</button><button type="button" disabled={!reason.trim() || removingId === pendingRemoval.assignment_id} onClick={() => { void handleRemove(pendingRemoval, reason); setPendingRemoval(null); }} className="flex-1 rounded-md bg-red-600 py-1.5 text-[10px] font-bold text-white disabled:opacity-50">Hapus</button></div></div>}
        </div>
    );
}