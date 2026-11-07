import { supabase } from '../../../lib/supabase';
import { getWibDateString } from '../utils/attendanceFormatters';

const callRpc = async (name, args) => {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw error;
    return data;
};

const CACHE_TTL = 60 * 1000;
const cache = new Map();
const invalidateAttendanceCache = () => ['couriers', 'settings', 'shifts'].forEach((key) => cache.delete(key));
const getCached = async (key, loader) => {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.createdAt < CACHE_TTL) return hit.value;
    const value = await loader();
    cache.set(key, { createdAt: Date.now(), value });
    return value;
};

export const attendanceService = {
    clockIn: (courierId, notes = '') => callRpc('rpc_courier_clock_in', { p_courier_id: courierId, p_notes: notes || null }),
    clockOut: (courierId, notes = '') => callRpc('rpc_courier_clock_out', { p_courier_id: courierId, p_notes: notes || null }),
    submitLeave: (courierId, payload) => callRpc('rpc_courier_submit_leave', {
        p_courier_id: courierId, p_start_date: payload.startDate, p_end_date: payload.endDate,
        p_leave_type: payload.leaveType, p_reason: payload.reason,
    }),
    updateConfig: async (adminId, payload) => {
        const result = await callRpc('rpc_superadmin_update_attendance_config', {
        p_admin_id: adminId, p_fine_per_minute: payload.finePerMinute,
        p_weekly_admin_fee_percent: payload.weeklyAdminFeePercent, p_grace_period_minutes: payload.gracePeriodMinutes,
        p_pagi_max_time: payload.pagiMaxTime, p_siang_max_time: payload.siangMaxTime, p_malam_max_time: payload.malamMaxTime,
        });
        invalidateAttendanceCache();
        return result;
    },
    overrideFine: (adminId, attendanceId, amount, reason) => callRpc('rpc_superadmin_override_fine', {
        p_admin_id: adminId, p_attendance_id: attendanceId, p_new_fine_amount: amount, p_reason: reason,
    }),
    setCourierConfig: async (adminId, courierId, shiftCode, isFineExempt) => {
        const result = await callRpc('rpc_superadmin_set_courier_config', {
            p_admin_id: adminId, p_courier_id: courierId, p_default_shift_code: shiftCode, p_is_fine_exempt: isFineExempt,
        });
        invalidateAttendanceCache();
        return result;
    },
    reviewLeave: (adminId, leaveId, status, adminNotes = '') => callRpc('rpc_superadmin_review_leave', {
        p_admin_id: adminId, p_leave_id: leaveId, p_status: status, p_admin_notes: adminNotes || null,
    }),
    getWeeklyPayrollSummary: (filters = {}) => callRpc('rpc_get_weekly_payroll_summary', {
        p_week_start: filters.weekStartDate, p_week_end: filters.weekEndDate, p_courier_id: filters.courierId,
    }),
    finalizeWeeklySettlement: (adminId, weekStartDate, weekEndDate, courierIds = null, notes = '') => callRpc('rpc_superadmin_finalize_weekly_settlement', {
        p_admin_id: adminId, p_week_start: weekStartDate, p_week_end: weekEndDate, p_courier_ids: courierIds, p_notes: notes || null,
    }),
    markWeeklySettlementPaid: (adminId, weekStartDate, weekEndDate, courierIds = null) => callRpc('rpc_superadmin_mark_weekly_settlement_paid', {
        p_admin_id: adminId, p_week_start: weekStartDate, p_week_end: weekEndDate, p_courier_ids: courierIds,
    }),
    getCourierPayslips: (courierId, filters = {}) => callRpc('rpc_courier_get_payslips', {
        p_courier_id: courierId, p_filter_mode: filters.mode || 'weekly', p_week_start: filters.weekStartDate || null,
        p_year: filters.year || null, p_month: filters.month || null,
    }),
    getSettings: () => getCached('settings', async () => {
        const { data, error } = await supabase.from('attendance_settings')
            .select('id, fine_per_minute, weekly_admin_fee_percent, grace_period_minutes, auto_clockout_time, week_start_dow')
            .eq('id', 1).limit(1).maybeSingle();
        if (error) throw error;
        return data;
    }),
    getShifts: () => getCached('shifts', async () => {
        const { data, error } = await supabase.from('attendance_shifts')
            .select('shift_code, shift_name, max_clock_in_time, is_active')
            .order('shift_code').limit(10);
        if (error) throw error;
        return data || [];
    }),
    getEffectiveCourierShift: async (courierId, date = getWibDateString()) => {
        const { data: override, error: overrideError } = await supabase.from('courier_shift_overrides')
            .select('id, courier_id, schedule_date, shift_code, notes')
            .eq('courier_id', courierId).eq('schedule_date', date).limit(1).maybeSingle();
        if (overrideError) throw overrideError;

        const shiftCode = override?.shift_code || null;
        let defaultShiftCode = null;
        if (!shiftCode) {
            const { data: courier, error: courierError } = await supabase.from('employees')
                .select('id, default_shift_code').eq('id', courierId).eq('role', 'courier').limit(1).maybeSingle();
            if (courierError) throw courierError;
            defaultShiftCode = courier?.default_shift_code || null;
        }

        const effectiveCode = shiftCode || defaultShiftCode;
        if (!effectiveCode) return { ...override, shift_code: null, max_clock_in_time: null };
        const { data: shift, error: shiftError } = await supabase.from('attendance_shifts')
            .select('shift_code, shift_name, max_clock_in_time, is_active')
            .eq('shift_code', effectiveCode).limit(1).maybeSingle();
        if (shiftError) throw shiftError;
        return { ...(override || {}), ...shift, shift_code: effectiveCode };
    },
    getTodayAttendance: async (courierId, date = getWibDateString()) => {
        const { data, error } = await supabase.from('courier_attendances')
            .select('id, courier_id, attendance_date, shift_code, scheduled_max_time, clock_in_at, clock_out_at, is_auto_clocked_out, total_work_minutes, status, late_minutes, late_fine_amount, calculated_fine_amount, is_fine_overridden, fine_override_reason, courier_notes')
            .eq('courier_id', courierId).eq('attendance_date', date).limit(1).maybeSingle();
        if (error) throw error;
        return data;
    },
    getAttendanceHistory: async (courierId, limit = 31) => {
        const { data, error } = await supabase.from('courier_attendances')
            .select('id, courier_id, attendance_date, shift_code, scheduled_max_time, clock_in_at, clock_out_at, is_auto_clocked_out, total_work_minutes, status, late_minutes, late_fine_amount, calculated_fine_amount, is_fine_overridden, fine_override_reason, courier_notes')
            .eq('courier_id', courierId).order('attendance_date', { ascending: false }).limit(limit);
        if (error) throw error;
        return data || [];
    },
    getLeaveRequests: async (courierId, limit = 20) => {
        const { data, error } = await supabase.from('courier_leave_requests')
            .select('id, courier_id, start_date, end_date, leave_type, reason, status, reviewed_by, reviewed_at, admin_notes')
            .eq('courier_id', courierId).order('start_date', { ascending: false }).limit(limit);
        if (error) throw error;
        return data || [];
    },
    getCouriers: (limit = 200) => getCached(`couriers:${limit}`, async () => {
        const { data, error } = await supabase.from('employees')
            .select('id, full_name, phone, is_online, default_shift_code, is_fine_exempt, is_attendance_active')
            .eq('role', 'courier').order('full_name').limit(limit);
        if (error) throw error;
        return data || [];
    }),
    getDailyAdminAttendance: async (date = getWibDateString(), limit = 200) => {
        const [couriers, attendanceResult, leaveResult] = await Promise.all([
            attendanceService.getCouriers(limit),
            supabase.from('courier_attendances').select('id, courier_id, attendance_date, shift_code, scheduled_max_time, clock_in_at, clock_out_at, is_auto_clocked_out, total_work_minutes, status, late_minutes, late_fine_amount, calculated_fine_amount, is_fine_overridden, fine_override_reason, courier_notes').eq('attendance_date', date).order('courier_id').limit(limit),
            supabase.from('courier_leave_requests').select('id, courier_id, start_date, end_date, leave_type, reason, status, reviewed_by, reviewed_at, admin_notes').lte('start_date', date).gte('end_date', date).eq('status', 'approved').limit(limit),
        ]);
        if (attendanceResult.error) throw attendanceResult.error;
        if (leaveResult.error) throw leaveResult.error;
        return { couriers, attendances: attendanceResult.data || [], activeLeaves: leaveResult.data || [] };
    },
    getWeeklyAttendances: async (weekStartDate, weekEndDate, limit = 2000) => {
        const { data, error } = await supabase.from('courier_attendances')
            .select('id, courier_id, attendance_date, clock_in_at, clock_out_at, total_work_minutes')
            .gte('attendance_date', weekStartDate).lte('attendance_date', weekEndDate)
            .order('attendance_date').limit(limit);
        if (error) throw error;
        return data || [];
    },
    getAdminLeaveRequests: async (status, limit = 200) => {
        let query = supabase.from('courier_leave_requests').select('id, courier_id, start_date, end_date, leave_type, reason, status, reviewed_by, reviewed_at, admin_notes').order('start_date', { ascending: false }).limit(limit);
        if (status) query = query.eq('status', status);
        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    },
    getShiftOverrides: async (date, limit = 200) => {
        const { data, error } = await supabase.from('courier_shift_overrides').select('id, courier_id, schedule_date, shift_code, notes, created_by').eq('schedule_date', date).limit(limit);
        if (error) throw error;
        return data || [];
    },
    upsertShiftOverride: async (payload) => {
        const { data, error } = await supabase.from('courier_shift_overrides').upsert({ courier_id: payload.courierId, schedule_date: payload.scheduleDate, shift_code: payload.shiftCode, notes: payload.notes || null, created_by: payload.createdBy || null }, { onConflict: 'courier_id,schedule_date' }).select('id, courier_id, schedule_date, shift_code, notes, created_by').limit(1).single();
        if (error) throw error;
        return data;
    },
    deleteShiftOverride: async (id) => {
        const { error } = await supabase.from('courier_shift_overrides').delete().eq('id', id).limit(1);
        if (error) throw error;
    },
    getWeeklySettlements: async (weekStartDate, weekEndDate, limit = 200) => {
        const { data, error } = await supabase.from('courier_weekly_settlements').select('id, courier_id, week_start_date, week_end_date, completed_orders_count, gross_delivery_fee, admin_fee_percent, admin_fee_amount, total_attendance_days, total_work_minutes, total_sick_days, total_cuti_days, total_libur_izin_days, total_late_days, total_late_minutes, total_late_fines, manual_adjustment_amount, manual_adjustment_notes, total_deduction_amount, net_courier_earning, settlement_status, is_locked, payslip_number, settled_at, paid_at, paid_by, paid_by_name, courier_name_snapshot, courier_phone_snapshot, courier_shift_snapshot, courier_bank_snapshot').eq('week_start_date', weekStartDate).eq('week_end_date', weekEndDate).limit(limit);
        if (error) throw error;
        return data || [];
    },
    saveWeeklySettlements: async (adminId, settlements) => {
        const rpcResult = await supabase.rpc('rpc_superadmin_save_weekly_settlement', {
            p_admin_id: adminId,
            p_settlements: settlements,
        });
        if (!rpcResult.error) return rpcResult.data;
        const { data, error } = await supabase.from('courier_weekly_settlements')
            .upsert(settlements, { onConflict: 'courier_id,week_start_date,week_end_date' })
            .select('id, courier_id, week_start_date, week_end_date, settlement_status').limit(settlements.length);
        if (error) throw error;
        return data || [];
    },
    upsertWeeklySettlement: async (payload, adminId) => attendanceService.saveWeeklySettlements(adminId, [payload]),
};

export default attendanceService;