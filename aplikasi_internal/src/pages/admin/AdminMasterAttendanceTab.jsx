import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import attendanceService from '../../modules/attendance/api/attendanceService';
import { formatDuration, formatWibDate, formatWibTime, getWeekRange } from '../../modules/attendance/utils/attendanceFormatters';

const DAY_FIELDS = [
    ['works_sunday', 'Min'], ['works_monday', 'Sen'], ['works_tuesday', 'Sel'], ['works_wednesday', 'Rab'],
    ['works_thursday', 'Kam'], ['works_friday', 'Jum'], ['works_saturday', 'Sab'],
];
const STATUS = {
    ok: ['OK', 'bg-emerald-50 text-emerald-700 border-emerald-200'],
    short_hours: ['Kurang jam kerja', 'bg-amber-50 text-amber-700 border-amber-200'],
    missing_days: ['Kurang hari kerja', 'bg-red-50 text-red-700 border-red-200'],
};
const shiftDate = (date, days) => {
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + days);
    return next.toISOString().slice(0, 10);
};
const defaultSchedule = () => Object.fromEntries(DAY_FIELDS.map(([field]) => [field, true]));
const leaveLabel = (summary) => Object.entries(summary || {}).map(([type, days]) => `${type}: ${days} hari`).join(' · ') || '-';
const getWeekDates = (weekStartDate) => Array.from({ length: 7 }, (_, index) => shiftDate(weekStartDate, index));
const formatShortDate = (value) => {
    if (!value) return '-';
    const date = new Date(`${value}T00:00:00+07:00`);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: '2-digit' }).format(date);
};

function StatusBadge({ status }) {
    const [label, className] = STATUS[status] || STATUS.ok;
    return <span className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-black ${className}`}>{label}</span>;
}

function ScheduleEditor({ courier, schedule, saving, onChange, onSave, onCancel }) {
    return <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
        <p className="mb-2 text-xs font-black text-slate-800">Roster kerja {courier.full_name}</p>
        <div className="grid grid-cols-7 gap-1">{DAY_FIELDS.map(([field, label]) => <label key={field} className={`cursor-pointer rounded-lg px-1 py-2 text-center text-[10px] font-bold ${schedule[field] ? 'bg-[#004aad] text-white' : 'bg-white text-slate-400 ring-1 ring-slate-200'}`}><input type="checkbox" checked={Boolean(schedule[field])} onChange={(event) => onChange(field, event.target.checked)} className="sr-only" />{label}</label>)}</div>
        <div className="mt-3 flex gap-2"><button type="button" disabled={saving} onClick={onSave} className="rounded-lg bg-[#004aad] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan roster'}</button><button type="button" disabled={saving} onClick={onCancel} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600">Batal</button></div>
    </div>;
}

function DailyAttendanceDetails({ weekDates, attendanceByDate = {}, leaveByDate = {}, schedule = {} }) {
    const isWorkday = (date) => {
        const dayField = DAY_FIELDS[new Date(`${date}T00:00:00Z`).getUTCDay()][0];
        return schedule?.[dayField] !== false;
    };
    const statusFor = (date, attendance, leave) => {
        if (leave) return `${leave.leave_type || 'Izin'}${leave.reason ? `: ${leave.reason}` : ''}`;
        if (!isWorkday(date)) return 'Libur';
        if (!attendance) return 'Belum absen';
        if (Number(attendance.late_minutes) > 0) return `Terlambat ${attendance.late_minutes} menit`;
        return 'Hadir';
    };
    const statusClassFor = (date, attendance, leave) => {
        if (leave) return 'border-blue-200 bg-blue-50 text-blue-700';
        if (!isWorkday(date)) return 'border-slate-200 bg-slate-100 text-slate-600';
        if (!attendance) return 'border-red-200 bg-red-50 text-red-700';
        if (Number(attendance.late_minutes) > 0) return 'border-amber-200 bg-amber-50 text-amber-700';
        return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    };
    return <div className="mt-4 w-full min-w-0 max-w-full overflow-x-auto rounded-xl border border-slate-100 overscroll-x-contain">
        <table className="w-full min-w-[560px] table-fixed text-left text-[10px] sm:text-[11px]">
            <colgroup><col className="w-[20%]" /><col className="w-[15%]" /><col className="w-[15%]" /><col className="w-[18%]" /><col className="w-[32%]" /></colgroup>
            <thead className="bg-slate-50 text-slate-500"><tr><th className="sticky left-0 z-10 bg-slate-50 break-words px-2 py-2 font-black shadow-[2px_0_4px_rgba(15,23,42,0.08)] sm:px-3">Hari / Tanggal</th><th className="break-words px-2 py-2 font-black sm:px-3">Clock-in</th><th className="break-words px-2 py-2 font-black sm:px-3">Clock-out</th><th className="break-words px-2 py-2 font-black sm:px-3">Total jam kerja</th><th className="break-words px-2 py-2 font-black sm:px-3">Status</th></tr></thead>
            <tbody>{weekDates.map((date) => {
                const attendance = attendanceByDate[date];
                const leave = leaveByDate[date];
                return <tr key={date} className="border-t border-slate-100"><td className="sticky left-0 z-[1] bg-white break-words px-2 py-2 font-semibold leading-tight text-slate-700 shadow-[2px_0_4px_rgba(15,23,42,0.08)] sm:px-3">{formatShortDate(date)}</td>{attendance ? <><td className="whitespace-nowrap px-2 py-2 sm:px-3">{formatWibTime(attendance.clock_in_at)}</td><td className="break-words px-2 py-2 sm:px-3">{attendance.is_auto_clocked_out ? 'Auto 00:01' : formatWibTime(attendance.clock_out_at)}</td><td className="break-words px-2 py-2 font-black leading-tight text-slate-800 sm:px-3">{formatDuration(attendance.total_work_minutes)}</td></> : <td colSpan="3" className="break-words px-2 py-2 text-slate-400 sm:px-3">-</td>}<td className="px-2 py-2 sm:px-3"><span className={`inline-flex max-w-full break-words rounded-full border px-2 py-1 text-[10px] font-bold leading-tight ${statusClassFor(date, attendance, leave)}`}>{statusFor(date, attendance, leave)}</span></td></tr>;
            })}</tbody>
        </table>
    </div>;
}

export default function AdminMasterAttendanceTab({ currentUser }) {
    const [week, setWeek] = useState(() => getWeekRange());
    const [rows, setRows] = useState([]);
    const [attendances, setAttendances] = useState([]);
    const [leaveRequests, setLeaveRequests] = useState([]);
    const [expandedAttendance, setExpandedAttendance] = useState(() => new Set());
    const [schedules, setSchedules] = useState({});
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('all');
    const [editingCourierId, setEditingCourierId] = useState(null);
    const [draftSchedule, setDraftSchedule] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [summary, roster, weeklyAttendances, weeklyLeaves] = await Promise.all([
                attendanceService.getWeeklyAttendanceMaster(currentUser.id, week.weekStartDate, week.weekEndDate),
                attendanceService.getCourierWorkSchedules(currentUser.id),
                attendanceService.getWeeklyAttendances(week.weekStartDate, week.weekEndDate),
                attendanceService.getWeeklyLeaveRequests(currentUser.id, week.weekStartDate, week.weekEndDate),
            ]);
            setRows(Array.isArray(summary) ? summary : []);
            setAttendances(Array.isArray(weeklyAttendances) ? weeklyAttendances : []);
            setLeaveRequests(Array.isArray(weeklyLeaves) ? weeklyLeaves : []);
            setSchedules(Object.fromEntries((Array.isArray(roster) ? roster : []).map((item) => [item.courier_id, item])));
            setError('');
        } catch (loadError) {
            setError(loadError.message || 'Data master absensi gagal dimuat.');
        } finally {
            setLoading(false);
        }
    }, [currentUser.id, week.weekEndDate, week.weekStartDate]);

    useEffect(() => {
        const timer = window.setTimeout(load, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const weekDates = useMemo(() => getWeekDates(week.weekStartDate), [week.weekStartDate]);
    const attendanceByCourier = useMemo(() => attendances.reduce((result, attendance) => {
        if (!result[attendance.courier_id]) result[attendance.courier_id] = {};
        result[attendance.courier_id][attendance.attendance_date] = attendance;
        return result;
    }, {}), [attendances]);
    const leaveByCourier = useMemo(() => leaveRequests.reduce((result, leave) => {
        if (!result[leave.courier_id]) result[leave.courier_id] = {};
        const start = leave.start_date < week.weekStartDate ? week.weekStartDate : leave.start_date;
        const end = leave.end_date > week.weekEndDate ? week.weekEndDate : leave.end_date;
        for (let date = start; date <= end; date = shiftDate(date, 1)) result[leave.courier_id][date] = leave;
        return result;
    }, {}), [leaveRequests, week.weekEndDate, week.weekStartDate]);
    const filteredRows = useMemo(() => {
        const keyword = search.trim().toLowerCase();
        return rows.filter((row) => (!keyword || `${row.courier_name || ''} ${row.courier_phone || ''}`.toLowerCase().includes(keyword)) && (status === 'all' || row.compliance_status === status));
    }, [rows, search, status]);

    const openEditor = (row) => {
        setEditingCourierId(row.courier_id);
        setDraftSchedule({ ...defaultSchedule(), ...(schedules[row.courier_id] || {}) });
    };
    const saveSchedule = async () => {
        if (!editingCourierId || !draftSchedule) return;
        setSaving(true);
        try {
            await attendanceService.saveCourierWorkSchedule(currentUser.id, editingCourierId, draftSchedule);
            toast.success('Roster hari kerja berhasil disimpan.');
            setEditingCourierId(null);
            setDraftSchedule(null);
            await load();
        } catch (saveError) {
            setError(saveError.message || 'Roster gagal disimpan.');
            toast.error(saveError.message || 'Roster gagal disimpan.');
        } finally {
            setSaving(false);
        }
    };
    const resetEditor = () => { setEditingCourierId(null); setDraftSchedule(null); };
    const missingLabel = (dates) => (Array.isArray(dates) ? dates.map((date) => formatWibDate(date)).join(', ') : '-');
    const toggleAttendance = (courierId) => setExpandedAttendance((current) => {
        const next = new Set(current);
        if (next.has(courierId)) next.delete(courierId); else next.add(courierId);
        return next;
    });

    return <section className="flex flex-col gap-4">
        <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div><h2 className="text-base font-black text-slate-900">Data Master Attendance</h2><p className="mt-1 text-xs text-slate-500">Pantau kepatuhan serta rincian clock-in, clock-out, dan jam kerja harian tiap kurir.</p></div>
                <div className="flex items-center gap-2"><button type="button" onClick={() => setWeek((current) => ({ weekStartDate: shiftDate(current.weekStartDate, -7), weekEndDate: shiftDate(current.weekEndDate, -7) }))} className="h-10 w-10 rounded-xl border border-slate-200 font-bold">◀</button><span className="min-w-48 text-center text-xs font-black text-slate-700">{week.weekStartDate} – {week.weekEndDate}</span><button type="button" onClick={() => setWeek((current) => ({ weekStartDate: shiftDate(current.weekStartDate, 7), weekEndDate: shiftDate(current.weekEndDate, 7) }))} className="h-10 w-10 rounded-xl border border-slate-200 font-bold">▶</button></div>
            </div>
            <div className="mt-4 grid gap-2 md:grid-cols-[1fr_210px]"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama atau nomor kurir..." className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#004aad]" /><select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold"><option value="all">Semua status</option><option value="ok">OK</option><option value="short_hours">Kurang jam kerja</option><option value="missing_days">Kurang hari kerja</option></select></div>
            <p className="mt-3 text-[11px] text-slate-500">Target hari hanya menghitung roster sampai hari ini. Izin approved mengurangi target hari dan jam kerja.</p>
        </div>
        {error && <p className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">{error}</p>}
        {loading ? <div className="rounded-2xl border border-blue-100 bg-white p-8 text-center text-sm font-bold text-slate-500">Memuat data master attendance...</div> : filteredRows.length === 0 ? <div className="rounded-2xl border border-blue-100 bg-white p-8 text-center text-sm text-slate-500">Tidak ada data kurir pada filter ini.</div> : <>
            <div className="hidden overflow-x-auto rounded-2xl border border-blue-100 bg-white shadow-sm lg:block"><table className="min-w-[1120px] w-full text-left text-xs"><thead className="bg-blue-50 text-slate-700"><tr>{['Kurir / Shift', 'Target', 'Kehadiran', 'Izin approved', 'Jam kerja', 'Telat', 'Status', 'Roster'].map((head) => <th key={head} className="px-3 py-3 font-black">{head}</th>)}</tr></thead><tbody>{filteredRows.map((row) => <Fragment key={row.courier_id}><tr className="border-t border-slate-100 align-top"><td className="px-3 py-3"><p className="font-black text-slate-900">{row.courier_name}</p><p className="mt-1 text-slate-500">{row.courier_phone || '-'} · {row.default_shift_code || '-'}</p></td><td className="px-3 py-3"><p>{row.required_work_days} hari wajib</p><p className="mt-1 text-slate-500">{formatDuration(row.target_work_minutes)}</p></td><td className="px-3 py-3"><p className="font-black">{row.attended_work_days}/{row.required_work_days} hari</p>{Number(row.missing_work_days) > 0 && <p className="mt-1 max-w-52 text-red-600">Kurang {row.missing_work_days} hari: {missingLabel(row.missing_dates)}</p>}</td><td className="px-3 py-3"><p>{row.approved_leave_days} hari</p><p className="mt-1 text-slate-500">{leaveLabel(row.leave_summary)}</p></td><td className="px-3 py-3"><p className="font-black">{formatDuration(row.actual_work_minutes)}</p><p className="mt-1 text-slate-500">Kurang {formatDuration(row.shortfall_work_minutes)}</p></td><td className="px-3 py-3">{row.late_days} hari · {formatDuration(row.late_minutes)}</td><td className="px-3 py-3"><StatusBadge status={row.compliance_status} /></td><td className="px-3 py-3">{editingCourierId === row.courier_id ? <ScheduleEditor courier={row} schedule={draftSchedule} saving={saving} onChange={(field, value) => setDraftSchedule((current) => ({ ...current, [field]: value }))} onSave={saveSchedule} onCancel={resetEditor} /> : <button type="button" onClick={() => openEditor(row)} className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-[#004aad]">Atur roster</button>}</td></tr><tr className="border-t border-slate-100"><td colSpan="8" className="px-3 pb-4"><DailyAttendanceDetails weekDates={weekDates} attendanceByDate={attendanceByCourier[row.courier_id] || {}} leaveByDate={leaveByCourier[row.courier_id] || {}} schedule={schedules[row.courier_id] || row} /></td></tr></Fragment>)}</tbody></table></div>
            <div className="grid min-w-0 gap-3 lg:hidden">{filteredRows.map((row) => { const isAttendanceExpanded = expandedAttendance.has(row.courier_id); return <article key={row.courier_id} className="-mx-4 min-w-0 overflow-hidden rounded-none border-y border-blue-100 bg-white p-4 shadow-sm lg:mx-0 lg:rounded-2xl lg:border"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate font-black text-slate-900">{row.courier_name}</h3><p className="mt-1 text-xs text-slate-500">{row.courier_phone || '-'} · Shift {row.default_shift_code || '-'}</p></div><StatusBadge status={row.compliance_status} /></div><div className="mt-4 grid grid-cols-2 gap-3 text-xs"><div><p className="text-slate-500">Kehadiran</p><p className="mt-1 font-black">{row.attended_work_days}/{row.required_work_days} hari</p></div><div><p className="text-slate-500">Jam kerja</p><p className="mt-1 font-black">{formatDuration(row.actual_work_minutes)}</p><p className="text-amber-700">Kurang {formatDuration(row.shortfall_work_minutes)}</p></div><div><p className="text-slate-500">Izin approved</p><p className="mt-1 font-black">{row.approved_leave_days} hari</p><p className="text-slate-500">{leaveLabel(row.leave_summary)}</p></div><div><p className="text-slate-500">Telat</p><p className="mt-1 font-black">{row.late_days} hari</p><p className="text-slate-500">{formatDuration(row.late_minutes)}</p></div></div>{Number(row.missing_work_days) > 0 && <p className="mt-3 rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-700">Kurang {row.missing_work_days} hari: {missingLabel(row.missing_dates)}</p>}<button type="button" onClick={() => toggleAttendance(row.courier_id)} className="mt-4 w-full rounded-xl border border-blue-200 py-2.5 text-xs font-bold text-[#004aad]">{isAttendanceExpanded ? 'Sembunyikan Kehadiran' : 'Lihat Kehadiran'}</button>{isAttendanceExpanded && <DailyAttendanceDetails weekDates={weekDates} attendanceByDate={attendanceByCourier[row.courier_id] || {}} leaveByDate={leaveByCourier[row.courier_id] || {}} schedule={schedules[row.courier_id] || row} />}<div className="mt-4">{editingCourierId === row.courier_id ? <ScheduleEditor courier={row} schedule={draftSchedule} saving={saving} onChange={(field, value) => setDraftSchedule((current) => ({ ...current, [field]: value }))} onSave={saveSchedule} onCancel={resetEditor} /> : <button type="button" onClick={() => openEditor(row)} className="w-full rounded-xl border border-blue-200 py-2.5 text-xs font-bold text-[#004aad]">Atur roster hari kerja</button>}</div></article>; })}</div>
        </>}
    </section>;
}