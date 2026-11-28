import { useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";

const money = (value) => `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export default function GroupAssignmentPanel({ order, assignments, loading, onRefresh, onRemove }) {
    const [removingId, setRemovingId] = useState(null);

    if (!order?.is_group_order) return null;

    const activeAssignments = (assignments || []).filter(item => item.status !== 'removed');
    const readyCount = activeAssignments.filter(item => ['bill_submitted', 'completed'].includes(item.status)).length;

    const handleRemove = async (assignment) => {
        const reason = window.prompt(`Alasan menghapus assignment ${assignment.courier_name || 'kurir'}:`);
        if (!reason?.trim()) return;
        setRemovingId(assignment.assignment_id);
        try {
            await onRemove(assignment.assignment_id, reason.trim());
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
                        <button type="button" onClick={() => handleRemove(assignment)} disabled={removingId === assignment.assignment_id} className="mt-2 flex w-full items-center justify-center gap-1 rounded-md border border-red-200 bg-red-50 py-1.5 text-[10px] font-bold text-red-600 disabled:opacity-50">
                            <Trash2 className="h-3 w-3" /> {removingId === assignment.assignment_id ? 'Menghapus...' : 'Hapus assignment'}
                        </button>
                    )}
                </div>
            ))}
        </div>
    );
}