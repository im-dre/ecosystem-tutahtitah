import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import attendanceService from '../api/attendanceService';
import LeaveRequestModal from './LeaveRequestModal';
import EarlyClockInReasonModal from '../../../components/modals/EarlyClockInReasonModal';
import CourierPayslipSection from './CourierPayslipSection';
import { CalendarOff, Hourglass } from 'lucide-react';
import { formatDuration, formatRupiah, formatWibDate, formatWibTime, getLiveWorkMinutes, getWeekRange, getWibDateString } from '../utils/attendanceFormatters';

const card = 'rounded-2xl border border-blue-100 bg-white p-4 shadow-sm';
const value = (row, ...keys) => keys.reduce((found, key) => found ?? row?.[key], undefined);
const courierIdOf = (user) => user?.id || user?.employee_id || user?.employee?.id;
const isPartTimeShift = (shiftCode) => String(shiftCode || '').toUpperCase() === 'PART_TIME';
const getMaxClockInLabel = (shift) => isPartTimeShift(shift?.shift_code)
    ? '-'
    : (shift?.max_clock_in_time || ({ PAGI: '07:00', SIANG: '12:00', MALAM: '18:00' }[shift?.shift_code] || '07:00'));
const getMinClockOutLabel = (shift) => isPartTimeShift(shift?.shift_code) ? '-' : (shift?.scheduled_min_clock_out_time || shift?.min_clock_out_time || '-');
const leaveStatusLabel = (status) => ({ pending: 'Menunggu Review', approved: 'Disetujui', rejected: 'Ditolak', cancelled: 'Dibatalkan' }[status] || status);
const leaveStatusClass = (status) => ({ pending: 'text-amber-700', approved: 'text-emerald-700', rejected: 'text-red-700', cancelled: 'text-slate-600' }[status] || 'text-[#004aad]');

export default function CourierAttendanceTab({ currentUser, onOnlineStatusChange }) {
    const courierId = courierIdOf(currentUser);
    const today = getWibDateString();
    const [state, setState] = useState({ shift: null, attendance: null, history: [], leaves: [], payroll: null });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [earlyModalOpen, setEarlyModalOpen] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const { weekStartDate, weekEndDate } = useMemo(() => getWeekRange(), []);

    const load = useCallback(async () => {
        if (!courierId) return;
        setLoading(true); setError('');
        try {
            const [shift, attendance, history, leaves, payrollRows] = await Promise.all([
                attendanceService.getEffectiveCourierShift(courierId, today),
                attendanceService.getTodayAttendance(courierId, today),
                attendanceService.getAttendanceHistory(courierId),
                attendanceService.getLeaveRequests(courierId),
                attendanceService.getWeeklyPayrollSummary({ courierId, weekStartDate, weekEndDate }),
            ]);
            setState({ shift, attendance, history, leaves, payroll: Array.isArray(payrollRows) ? payrollRows[0] : payrollRows });
        } catch (loadError) { setError(loadError.message || 'Data absensi gagal dimuat.'); }
        finally { setLoading(false); }
    }, [courierId, today, weekStartDate, weekEndDate]);
    useEffect(() => {
        const timer = setTimeout(() => { load(); }, 0);
        return () => clearTimeout(timer);
    }, [load]);
    useEffect(() => {
        const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
        return () => window.clearInterval(timer);
    }, []);

    const clock = async (action, notes = '') => {
        try { const result = await attendanceService[action](courierId, notes); const pending = Boolean(result?.pending_verification || result?.attendance?.status === 'pending_verification'); onOnlineStatusChange?.(action === 'clockIn' && !pending); await load(); if (pending) toast.success('Alasan terkirim. Menunggu verifikasi Super Admin.'); else toast.success(action === 'clockIn' ? 'Clock-In Berhasil! Status Anda sekarang Online.' : 'Clock-Out Berhasil! Riwayat kehadiran sudah diperbarui.'); setEarlyModalOpen(false); }
        catch (clockError) { if (action === 'clockIn' && String(clockError.message || '').includes('EARLY_CLOCK_IN_REASON_REQUIRED')) setEarlyModalOpen(true); else { setError(clockError.message || 'Aksi absensi gagal.'); toast.error(clockError.message || 'Aksi absensi gagal.'); } }
    };
    const submitLeave = async (form) => {
        setSubmitting(true);
        try { await attendanceService.submitLeave(courierId, form); setModalOpen(false); await load(); toast.success('Pengajuan libur/izin berhasil dikirim dan menunggu persetujuan Admin'); }
        catch (submitError) { setError(submitError.message || 'Pengajuan gagal dikirim.'); toast.error(submitError.message || 'Pengajuan gagal dikirim.'); }
        finally { setSubmitting(false); }
    };
    const attendance = state.attendance;
    const payroll = state.payroll || {};
    const hasClockedOut = Boolean(attendance?.clock_out_at);
    const isWorking = Boolean(attendance?.clock_in_at && !hasClockedOut);
    const adminFee = value(payroll, 'admin_fee_amount', 'weekly_admin_fee_amount', 'admin_deduction_amount') ?? Number(value(payroll, 'gross_shipping', 'gross_ongkir') || 0) * 0.1;
    const lateFines = value(payroll, 'total_late_fines', 'late_fine_amount', 'total_late_fine') || 0;
    const lateMinutes = Number(value(payroll, 'total_late_minutes') || 0);
    const shortfallMinutes = Number(value(payroll, 'total_shortfall_minutes') || 0);
    const shortfallFines = Number(value(payroll, 'total_work_shortfall_fines') || 0);
    const usedLibur = state.leaves.some((leave) => leave.leave_type === 'libur' && ['pending', 'approved'].includes(leave.status));
    const activeLeave = state.leaves.find((leave) => leave.status === 'approved' && today >= leave.start_date && today <= leave.end_date);
    const gross = value(payroll, 'gross_shipping', 'gross_ongkir', 'total_gross_shipping') || 0;
    const deposit = Number(adminFee) + Number(lateFines) + shortfallFines;
    const net = value(payroll, 'net_earnings', 'courier_net_income', 'net_income') ?? Number(gross) - deposit;
    if (!courierId) return <div className={card}>Profil kurir belum tersedia.</div>;

    return <div className="flex flex-col gap-4 p-3">
        <div className="flex items-center justify-between"><div><h2 className="text-lg font-black text-gray-900">Absensi Kurir</h2><p className="text-xs text-gray-500">{formatWibDate(today)}</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold text-[#004aad]">Minggu berjalan</span></div>{attendance?.status === 'pending_verification' && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900"><span className="inline-flex items-center gap-1"><Hourglass className="h-3.5 w-3.5" aria-hidden="true" /> Menunggu Verifikasi Super Admin (Clock-In Lebih Awal)</span><p className="mt-1 font-normal">Alasan: {attendance.early_clock_in_reason || 'Alasan belum tersedia.'}</p></div>}
        {error && <div className="rounded-xl bg-red-50 p-3 text-xs font-bold text-red-700">{error}</div>}{activeLeave && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900"><span className="inline-flex items-center gap-1"><CalendarOff className="h-3.5 w-3.5" aria-hidden="true" /> Anda Sedang Dalam Masa Cuti / Libur Resmi Hari Ini</span><p className="mt-1 text-xs font-normal">Jenis: {activeLeave.leave_type} · {formatWibDate(activeLeave.start_date)} – {formatWibDate(activeLeave.end_date)}. Kewajiban Clock-In tidak berlaku hari ini.</p></div>}
        <section className={`${card} bg-gradient-to-br from-[#004aad] to-[#006ee6] text-white`}><p className="text-xs font-bold uppercase opacity-80">Shift Hari Ini</p><h3 className="mt-1 text-xl font-black">{state.shift?.shift_name || state.shift?.shift_code || 'Shift belum diatur'}</h3><p className="mt-1 text-xs opacity-90">Batas Masuk: {getMaxClockInLabel(state.shift)}{isPartTimeShift(state.shift?.shift_code) ? '' : ' WIB'}</p>{!isPartTimeShift(state.shift?.shift_code) && <p className="mt-1 text-xs opacity-90">Waktu Minimum Clock-Out: {getMinClockOutLabel(state.shift)} WIB</p>}{loading ? <p className="mt-4 text-sm">Memuat...</p> : isWorking ? <><p className="mt-4 text-sm">Clock-in {formatWibTime(attendance.clock_in_at)} · Kamu sedang online.</p><button onClick={() => clock('clockOut')} className="mt-3 w-full rounded-xl bg-white py-3 text-sm font-bold text-[#004aad]">Clock-Out</button><p className="mt-2 text-[10px] opacity-80">Jika tidak di-Clock-Out manual, otomatis ter-Clock-Out pukul 00:01 WIB.</p></> : <><button onClick={() => clock('clockIn')} className="mt-4 w-full rounded-xl bg-white py-3 text-sm font-bold text-[#004aad]">{hasClockedOut ? 'Lanjut Kerja Kembali / Re-Online Hari Ini' : 'Clock-In & Mulai Online'}</button>{hasClockedOut && <p className="mt-2 text-xs opacity-90">Clock-out terakhir: {formatWibTime(attendance.clock_out_at)}</p>}</>}</section>
        <section className={card}><h3 className="mb-3 font-black text-gray-900">Ringkasan Pendapatan & Potongan Minggu Ini</h3><div className="grid grid-cols-2 gap-3 text-xs">{[['Total Order Selesai', value(payroll, 'completed_orders', 'total_completed_orders') || 0], ['Total Jam Kerja', formatDuration(getLiveWorkMinutes(attendance, nowMs))], ['Gross Ongkir', formatRupiah(gross)], ['Potongan Admin 10%', formatRupiah(adminFee)], [`Denda Telat Masuk (${lateMinutes}m)`, `- ${formatRupiah(lateFines)}`], [`Denda Kurang Jam Kerja (${formatDuration(shortfallMinutes)})`, `- ${formatRupiah(shortfallFines)}`], ['Total Setoran ke Admin', formatRupiah(deposit)], ['Pendapatan Bersih Kurir', formatRupiah(net)]].map(([label, amount]) => <div key={label} className="rounded-xl bg-gray-50 p-3"><p className="text-gray-500">{label}</p><p className="mt-1 font-black text-gray-900">{amount}</p></div>)}</div></section>
        <CourierPayslipSection courierId={courierId} />
        <section className={card}><div className="mb-3 flex items-center justify-between"><h3 className="font-black text-gray-900">Pengajuan Libur / Cuti</h3><button onClick={() => setModalOpen(true)} className="rounded-lg bg-[#004aad] px-3 py-2 text-xs font-bold text-white">Ajukan</button></div>{state.leaves.length ? state.leaves.map((leave) => <div key={leave.id} className="border-t py-3 text-xs"><div className="flex justify-between font-bold"><span>{leave.leave_type}</span><span className={leaveStatusClass(leave.status)}>{leaveStatusLabel(leave.status)}</span></div><p>{formatWibDate(leave.start_date)} – {formatWibDate(leave.end_date)}</p><p className="text-gray-500">{leave.reason}</p>{leave.admin_notes && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600"><span className="font-bold">Catatan admin:</span> {leave.admin_notes}</p>}</div>) : <p className="text-xs text-gray-500">Belum ada pengajuan.</p>}</section>
        <section className={card}><h3 className="mb-3 font-black text-gray-900">Riwayat Kehadiran Harian</h3>{state.history.length ? state.history.map((item) => <div key={item.id} className="flex items-center justify-between border-t py-3 text-xs"><div><p className="font-bold">{formatWibDate(item.attendance_date)}</p><p className="text-gray-500">{item.shift_code} · masuk {formatWibTime(item.clock_in_at)}</p></div><div className="text-right"><p className="font-bold">{item.status}</p><p className="text-gray-500">Denda Telat Masuk {formatRupiah(item.late_fine_amount)}</p><p className="text-gray-500">Kekurangan Jam Kerja {formatDuration(item.work_shortfall_minutes)}</p><p className="text-gray-500">Denda Kurang Jam Kerja {formatRupiah(item.work_shortfall_fine_amount)}</p></div></div>) : <p className="text-xs text-gray-500">Belum ada riwayat kehadiran.</p>}</section>
        <LeaveRequestModal isOpen={modalOpen} onClose={() => setModalOpen(false)} onSubmit={submitLeave} isSubmitting={submitting} liburQuota={usedLibur ? 0 : 1} /><EarlyClockInReasonModal isOpen={earlyModalOpen} onClose={() => setEarlyModalOpen(false)} onSubmit={(reason) => clock('clockIn', reason)} isSubmitting={loading} />
    </div>;
}