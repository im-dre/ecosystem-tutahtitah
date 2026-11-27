import { useCallback, useEffect, useState } from 'react';
import attendanceService from '../api/attendanceService';
import { formatRupiah, formatWibDate, formatWibTime, getWeekRange } from '../utils/attendanceFormatters';

const amount = (value) => Number(value || 0);
const getPayslipTotals = (slip) => {
    const gross = amount(slip.gross_delivery_fee);
    const deductions = amount(slip.admin_fee_amount)
        + amount(slip.cash_fund_amount)
        + amount(slip.total_late_fines)
        + amount(slip.total_work_shortfall_fines)
        + amount(slip.manual_adjustment_amount);

    return {
        totalDeductions: deductions,
        netEarning: gross - deductions,
    };
};

const printSlip = (slip) => {
    const popup = window.open('', '_blank', 'width=800,height=900');
    if (!popup) return;
    const { totalDeductions, netEarning } = getPayslipTotals(slip);

    popup.document.write(`<html><head><title>${slip.payslip_number || 'Slip Gaji'}</title><style>
        @page { size: A4; margin: 18mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #172033; font: 14px Arial, sans-serif; line-height: 1.5; }
        h1 { margin: 0 0 8px; color: #0047AB; font-size: 21px; }
        h3 { margin: 20px 0 8px; color: #172033; font-size: 15px; }
        .header { border-bottom: 2px solid #0047AB; padding-bottom: 14px; }
        .meta { color: #536176; margin: 3px 0; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .box { border: 1px solid #dbe5f2; border-radius: 8px; padding: 11px 12px; }
        .label { color: #536176; font-size: 12px; }
        .amount-row { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; border-bottom: 1px solid #edf1f6; }
        .amount-row:last-child { border-bottom: 0; }
        .amount-row strong { white-space: nowrap; }
        .net { margin: 18px 0; padding: 15px 16px; border-radius: 8px; background: #e8f2ff; color: #0047AB; font-size: 19px; font-weight: bold; }
        .stamp { border: 2px solid #0047AB; border-radius: 8px; padding: 11px; color: #0047AB; text-align: center; font-weight: bold; }
        @media print { .no-print { display: none; } }
    </style></head><body>
        <div class="header"><h1>SLIP PENDAPATAN MITRA KURIR — TUTAHTITAH ECOSYSTEM</h1>
            <div class="meta"><b>${slip.payslip_number || '-'}</b></div>
            <div class="meta">Periode Minggu–Sabtu: ${slip.week_start_date} – ${slip.week_end_date}</div>
        </div>
        <h3>Informasi Pribadi & Status Mitra</h3>
        <div class="grid">
            <div class="box"><span class="label">Nama Lengkap</span><br><b>${slip.courier_name_snapshot || '-'}</b></div>
            <div class="box"><span class="label">No. WhatsApp / ID</span><br><b>${slip.courier_phone_snapshot || '-'}</b></div>
            <div class="box"><span class="label">Status Kemitraan</span><br><b>Mitra / Kurir Resmi TutahTitah</b></div>
            <div class="box"><span class="label">Shift Kerja</span><br><b>${slip.courier_shift_snapshot || '-'}</b></div>
            <div class="box"><span class="label">Rekening Pencairan</span><br><b>${slip.courier_bank_snapshot || '-'}</b></div>
        </div>
        <h3>Ringkasan Pendapatan & Potongan</h3>
        <div class="box">
            <div class="amount-row"><span>Total Order Selesai</span><strong>${slip.completed_orders_count || 0} Order</strong></div>
            <div class="amount-row"><span>Pendapatan Ongkir Kotor</span><strong>${formatRupiah(slip.gross_delivery_fee)}</strong></div>
            <div class="amount-row"><span>Potongan Admin (${slip.admin_fee_percent || 0}%)</span><strong>- ${formatRupiah(slip.admin_fee_amount)}</strong></div>
            <div class="amount-row"><span>Uang Kas Mingguan</span><strong>- ${formatRupiah(slip.cash_fund_amount || 0)}</strong></div>
            <div class="amount-row"><span>Denda Telat Masuk (${slip.total_late_minutes || 0} menit)</span><strong>- ${formatRupiah(slip.total_late_fines)}</strong></div>
            <div class="amount-row"><span>Denda Kurang Jam Kerja (${slip.total_shortfall_minutes || 0} menit)</span><strong>- ${formatRupiah(slip.total_work_shortfall_fines)}</strong></div>
            <div class="amount-row"><span>Total Potongan / Kewajiban Admin</span><strong>${formatRupiah(totalDeductions)}</strong></div>
        </div>
        <p class="net">TAKE HOME PAY / PENDAPATAN BERSIH DITERIMA: ${formatRupiah(netEarning)}</p>
        <div class="stamp">DISAHKAN SECARA DIGITAL OLEH MANAGEMENT TUTAHTITAH<br>PAID / LUNAS · ${formatWibDate(slip.paid_at)} ${formatWibTime(slip.paid_at)} WIB<br>Disahkan oleh: ${slip.paid_by_name || 'Management TutahTitah'}</div>
    </body></html>`);
    popup.document.close();
    popup.print();
};

export default function CourierPayslipSection({ courierId }) {
    const initial = getWeekRange(); const now = new Date(); const [mode, setMode] = useState('weekly'); const [weekStart, setWeekStart] = useState(initial.weekStartDate); const [year, setYear] = useState(now.getFullYear()); const [month, setMonth] = useState(now.getMonth() + 1); const [slips, setSlips] = useState([]); const [error, setError] = useState('');
    const load = useCallback(async () => { try { const data = await attendanceService.getCourierPayslips(courierId, { mode, weekStartDate: weekStart, year, month }); setSlips(Array.isArray(data) ? data : []); } catch (e) { setError(e.message); } }, [courierId, mode, weekStart, year, month]);
    useEffect(() => { const timer = setTimeout(() => { if (courierId) load(); }, 0); return () => clearTimeout(timer); }, [courierId, load]);
    const move = (days) => { const date = new Date(`${weekStart}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + days); setWeekStart(date.toISOString().slice(0, 10)); };
    return <section className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-black">Slip Gaji (Payslip)</h3><div className="flex gap-1"><button onClick={() => setMode('weekly')} className="rounded-lg bg-[#004aad] px-3 py-2 text-xs font-bold text-white">Per Minggu</button><button onClick={() => setMode('monthly')} className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-[#004aad]">Per Bulan</button></div></div><div className="my-3 flex items-center gap-2 text-xs">{mode === 'weekly' ? <><button onClick={() => move(-7)} className="rounded-lg border px-3 py-2">◀</button><b className="flex-1 text-center">{weekStart}</b><button onClick={() => move(7)} className="rounded-lg border px-3 py-2">▶</button></> : <><select value={month} onChange={(event) => setMonth(Number(event.target.value))} className="rounded-lg border p-2">{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select><input type="number" value={year} onChange={(event) => setYear(Number(event.target.value))} className="w-24 rounded-lg border p-2" /></>}</div>{error && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{error}</p>}{!slips.length && !error && <p className="rounded-lg bg-slate-50 p-4 text-center text-xs text-slate-500">Slip gaji periode ini belum diterbitkan / menunggu konfirmasi pembayaran Admin.</p>}<div className="grid gap-3">{slips.map((slip) => { const { netEarning } = getPayslipTotals(slip); return <div key={slip.id || slip.payslip_number} className="rounded-xl border p-3"><b>{slip.payslip_number}</b><p className="text-xs text-slate-500">{slip.week_start_date} – {slip.week_end_date}</p><p className="font-black text-[#004aad]">{formatRupiah(netEarning)}</p><button onClick={() => printSlip(slip)} className="mt-3 w-full rounded-lg bg-[#004aad] px-3 py-2 text-xs font-bold text-white">Unduh / Cetak Slip</button></div>; })}</div></section>;
}