
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import attendanceService from '../api/attendanceService';
import { formatWibDate } from '../utils/attendanceFormatters';
import RollbackLeaveDateModal from '../../../components/modals/RollbackLeaveDateModal';

export default function LeaveApprovalManager({ currentUser }) {
    const [filter, setFilter] = useState('pending');
    const [items, setItems] = useState([]);
    const [couriers, setCouriers] = useState([]);
    const [notes, setNotes] = useState({});
    const [error, setError] = useState('');
    const [rollbackItem, setRollbackItem] = useState(null);
    const [isRollingBack, setIsRollingBack] = useState(false);
    const load = useCallback(async () => {
        try {
            const [requests, people] = await Promise.all([attendanceService.getAdminLeaveRequests(filter), attendanceService.getCouriers()]);
            setItems(requests); setCouriers(people); setError('');
        } catch (e) { setError(e.message); }
    }, [filter]);
    useEffect(() => { const timer = setTimeout(load, 0); return () => clearTimeout(timer); }, [load]);
    const review = async (item, status) => {
        try {
            await attendanceService.reviewLeave(currentUser.id, item.id, status, notes[item.id] || '');
            await load();
            toast.success(status === 'pending' ? 'Approval berhasil dibatalkan dan dikembalikan ke Pending' : `Pengajuan ${status === 'approved' ? 'berhasil disetujui' : 'berhasil ditolak'}.`);
        } catch (e) { setError(e.message); toast.error(e.message); }
    };
    const rollbackDate = async ({ rollbackDate: selectedDate, notes: rollbackNotes }) => {
        if (!rollbackItem || isRollingBack) return;
        setIsRollingBack(true);
        try {
            await attendanceService.rollbackLeaveDate(currentUser.id, rollbackItem.id, selectedDate, rollbackNotes);
            setRollbackItem(null);
            await load();
            toast.success(`${formatWibDate(selectedDate)} berhasil dikembalikan ke Pending.`);
        } catch (e) { setError(e.message); toast.error(e.message); }
        finally { setIsRollingBack(false); }
    };
    return <div className="flex flex-col gap-3">
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-full rounded-xl border p-3 text-sm"><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
        {error && <p className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}
        <div className="grid grid-cols-1 gap-3">{items.map((item) => { const name = couriers.find((courier) => courier.id === item.courier_id)?.full_name || item.courier_id; const isMultiDay = item.start_date !== item.end_date; return <article key={item.id} className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-2"><h3 className="min-w-0 font-black">{name}</h3><span className="shrink-0 rounded-full bg-blue-50 px-2 py-1 text-xs font-bold text-[#004aad]">{item.status}</span></div><p className="mt-2 text-xs">{item.leave_type} · {formatWibDate(item.start_date)} – {formatWibDate(item.end_date)}</p><p className="mt-2 text-sm text-gray-600">{item.reason}</p>{item.admin_notes && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600"><span className="font-bold">Catatan admin:</span> {item.admin_notes}</p>}{filter === 'pending' && <><textarea placeholder="Catatan admin (opsional)" value={notes[item.id] || ''} onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })} className="mt-3 min-h-20 w-full rounded-lg border p-2 text-xs" /><div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2"><button onClick={() => review(item, 'approved')} className="w-full rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white">Approve</button><button onClick={() => review(item, 'rejected')} className="w-full rounded-xl bg-red-600 py-3 text-xs font-bold text-white">Reject</button></div></>}{item.status === 'approved' && (isMultiDay ? <button onClick={() => setRollbackItem({ ...item, courierName: name })} className="mt-3 w-full rounded-xl bg-amber-500 py-3 text-xs font-bold text-white">Pilih Tanggal Rollback</button> : <button onClick={() => review(item, 'pending')} className="mt-3 w-full rounded-xl bg-amber-500 py-3 text-xs font-bold text-white">Rollback ke Pending</button>)}</article>; })}</div>
        {rollbackItem && <RollbackLeaveDateModal key={rollbackItem.id} isOpen leave={rollbackItem} courierName={rollbackItem.courierName} isSubmitting={isRollingBack} onClose={() => !isRollingBack && setRollbackItem(null)} onSubmit={rollbackDate} />}
    </div>;
}