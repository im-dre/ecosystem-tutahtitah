import { useState } from 'react';
import DailyAttendanceMonitor from './DailyAttendanceMonitor';
import WeeklyPayrollSettlement from './WeeklyPayrollSettlement';
import LeaveApprovalManager from './LeaveApprovalManager';
import AttendanceSettingsPanel from './AttendanceSettingsPanel';
export default function SuperAdminAttendanceTab({ currentUser }) {
    const [tab, setTab] = useState('daily'); const tabs = [['daily', 'Monitor Harian'], ['weekly', 'Settlement Mingguan'], ['leave', 'Approval Cuti'], ['settings', 'Pengaturan']];
    if (currentUser?.role !== 'admin' || currentUser?.is_super_admin !== true) return <div className="rounded-2xl bg-red-50 p-5 text-center text-sm font-bold text-red-700">Akses khusus Super Admin.</div>;
    return <div className="flex flex-col gap-4 p-3"><div className="flex gap-2 overflow-x-auto">{tabs.map(([key, label]) => <button key={key} onClick={() => setTab(key)} className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold ${tab === key ? 'bg-[#004aad] text-white' : 'bg-blue-50 text-[#004aad]'}`}>{label}</button>)}</div>{tab === 'daily' && <DailyAttendanceMonitor currentUser={currentUser} />}{tab === 'weekly' && <WeeklyPayrollSettlement currentUser={currentUser} />}{tab === 'leave' && <LeaveApprovalManager currentUser={currentUser} />}{tab === 'settings' && <AttendanceSettingsPanel currentUser={currentUser} />}</div>;
}