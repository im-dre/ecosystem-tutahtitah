import { supabase } from '../../../lib/supabase';
import { getWibDateString } from '../utils/attendanceFormatters';

const callRpc = async (name, args) => {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw error;
    return data;
};

const CACHE_TTL = 60 * 1000;
const cache = new Map();
const invalidateAttendanceCache = () => {
    for (const key of cache.keys()) {
        if (key === 'settings' || key === 'shifts' || key.startsWith('couriers:')) cache.delete(key);
    }
};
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
    forceClockOut: (adminId, attendanceId, courierId) => callRpc('rpc_superadmin_force_clock_out', { p_admin_id: adminId, p_attendance_id: attendanceId, p_courier_id: courierId }),
    submitLeave: (courierId, payload) => callRpc('rpc_courier_submit_leave', {
        p_courier_id: courierId, p_start_date: payload.startDate, p_end_date: payload.endDate,
        p_leave_type: payload.leaveType, p_reason: payload.reason,
    }),
    updateConfig: async (adminId, payload) => {
        const result = await callRpc('rpc_superadmin_update_attendance_config', {
        p_admin_id: adminId, p_fine_per_minute: payload.finePerMinute,
        p_weekly_admin_fee_percent: payload.weeklyAdminFeePercent, p_grace_period_minutes: payload.gracePeriodMinutes,
        p_pagi_max_time: payload.pagiMaxTime, p_siang_max_time: payload.siangMaxTime, p_malam_max_time: payload.malamMaxTime,
        p_part_time_min_hours_per_week: payload.partTimeMinHoursPerWeek, p_part_time_fine_per_hour: payload.partTimeFinePerHour,
        p_daily_min_work_hours: payload.dailyMinWorkHours, p_daily_shortfall_fine_per_hour: payload.dailyShortfallFinePerHour,
        p_early_clock_in_threshold_minutes: payload.earlyClockInThresholdMinutes,
        p_pagi_min_clock_out_time: payload.pagiMinClockOutTime, p_siang_min_clock_out_time: payload.siangMinClockOutTime,
        p_malam_min_clock_out_time: payload.malamMinClockOutTime,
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
    rollbackLeaveDate: (adminId, leaveId, rollbackDate, adminNotes) => callRpc('rpc_superadmin_rollback_leave_date', {
        p_admin_id: adminId, p_leave_id: leaveId, p_rollback_date: rollbackDate, p_admin_notes: adminNotes,
    }),
    getCourierWorkSchedules: (adminId) => callRpc('rpc_superadmin_get_courier_work_schedules', { p_admin_id: adminId }),
    saveCourierWorkSchedule: (adminId, courierId, schedule) => callRpc('rpc_superadmin_save_courier_work_schedule', {
        p_admin_id: adminId,
        p_courier_id: courierId,
        p_works_sunday: Boolean(schedule.works_sunday),
        p_works_monday: Boolean(schedule.works_monday),
        p_works_tuesday: Boolean(schedule.works_tuesday),
        p_works_wednesday: Boolean(schedule.works_wednesday),
        p_works_thursday: Boolean(schedule.works_thursday),
        p_works_friday: Boolean(schedule.works_friday),
        p_works_saturday: Boolean(schedule.works_saturday),
    }),
    getWeeklyAttendanceMaster: (adminId, weekStartDate, weekEndDate) => callRpc('rpc_superadmin_get_weekly_attendance_master', {
        p_admin_id: adminId, p_week_start: weekStartDate, p_week_end: weekEndDate,
    }),
    getWeeklyPayrollSummary: async (filters = {}) => {
        const weekStartDate = filters.weekStartDate;
        const weekEndDate = filters.weekEndDate;
        const [summary, attendanceResult, courierList, settings] = await Promise.all([
            callRpc('rpc_get_weekly_payroll_summary', {
                p_week_start: weekStartDate,
                p_week_end: weekEndDate,
                p_courier_id: filters.courierId,
            }),
            supabase.from('courier_attendances')
                .select('courier_id, shift_code, late_minutes, late_fine_amount, work_shortfall_minutes, work_shortfall_fine_amount, total_work_minutes')
                .gte('attendance_date', weekStartDate)
                .lte('attendance_date', weekEndDate)
                .limit(5000),
            attendanceService.getCouriers(),
            attendanceService.getSettings(),
        ]);
        if (attendanceResult.error) throw attendanceResult.error;

        const courierById = new Map(courierList.map((courier) => [courier.id, courier]));
        const attendanceByCourier = new Map();
        (attendanceResult.data || []).forEach((attendance) => {
            const current = attendanceByCourier.get(attendance.courier_id) || {
                lateMinutes: 0, lateFines: 0, shortfallMinutes: 0, shortfallFines: 0, totalWorkMinutes: 0, shiftCode: attendance.shift_code,
            };
            current.lateMinutes += Number(attendance.late_minutes || 0);
            current.lateFines += Number(attendance.late_fine_amount || 0);
            current.shortfallMinutes += Number(attendance.work_shortfall_minutes || 0);
            current.shortfallFines += Number(attendance.work_shortfall_fine_amount || 0);
            current.totalWorkMinutes += Number(attendance.total_work_minutes || 0);
            current.shiftCode = attendance.shift_code || current.shiftCode;
            attendanceByCourier.set(attendance.courier_id, current);
        });

        return (Array.isArray(summary) ? summary : summary ? [summary] : []).map((row) => {
            const courierId = row.courier_id;
            const courier = courierById.get(courierId);
            const attendance = attendanceByCourier.get(courierId) || { lateMinutes: 0, lateFines: 0, shortfallMinutes: 0, shortfallFines: 0, totalWorkMinutes: 0 };
            const shiftCode = String(row.courier_shift_snapshot || row.shift_code || attendance.shiftCode || courier?.default_shift_code || '').toUpperCase();
            const exempt = Boolean(courier?.is_fine_exempt);
            const isPartTime = shiftCode === 'PART_TIME';
            const partTimeMinimum = Number(settings?.part_time_min_hours_per_week || 0) * 60;
            const shortfallMinutes = isPartTime
                ? Math.max(0, partTimeMinimum - attendance.totalWorkMinutes)
                : attendance.shortfallMinutes;
            const shortfallFines = exempt
                ? 0
                : isPartTime
                    ? (shortfallMinutes / 60) * Number(settings?.part_time_fine_per_hour || 0)
                    : attendance.shortfallFines;
            const lateFines = exempt ? 0 : attendance.lateFines;
            const adminFee = Number(row.admin_fee_amount || 0);
            const cashFundAmount = Number(row.cash_fund_amount ?? settings?.kas_share ?? 0);
            const totalDeduction = adminFee + lateFines + shortfallFines + cashFundAmount;
            const gross = Number(row.gross_delivery_fee || row.gross_shipping || row.gross_ongkir || 0);
            return {
                ...row,
                total_late_minutes: attendance.lateMinutes,
                total_late_fines: lateFines,
                total_shortfall_minutes: shortfallMinutes,
                total_work_shortfall_fines: shortfallFines,
                total_deduction_to_admin: totalDeduction,
                total_deduction_amount: totalDeduction,
                cash_fund_amount: cashFundAmount,
                net_courier_earning: gross - totalDeduction,
            };
        });
    },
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
    reviewEarlyClockIn: (adminId, attendanceId, decision, adminNotes = '') => callRpc('rpc_superadmin_review_early_clock_in', {
        p_admin_id: adminId, p_attendance_id: attendanceId, p_decision: decision, p_admin_notes: adminNotes || null,
    }),
    getSettings: () => getCached('settings', async () => {
        const [{ data, error }, { data: appSettings, error: appSettingsError }, shifts] = await Promise.all([supabase.from('attendance_settings')
            .select('id, fine_per_minute, weekly_admin_fee_percent, grace_period_minutes, auto_clockout_time, week_start_dow, daily_min_work_hours, daily_shortfall_fine_per_hour, early_clock_in_threshold_minutes, part_time_min_hours_per_week, part_time_fine_per_hour')
            .eq('id', 1).limit(1).maybeSingle(), supabase.from('app_settings')
            .select('id, kas_share')
            .eq('id', 1).limit(1).maybeSingle(), attendanceService.getShifts()]);
        if (error) throw error;
        if (appSettingsError) throw appSettingsError;
        const maxTimeByShift = (shifts || []).reduce((result, item) => {
            result[String(item.shift_code || '').toUpperCase()] = item.max_clock_in_time;
            return result;
        }, {});
        return {
            ...data,
            kas_share: appSettings?.kas_share ?? 0,
            pagi_max_time: maxTimeByShift.PAGI || null,
            siang_max_time: maxTimeByShift.SIANG || null,
            malam_max_time: maxTimeByShift.MALAM || null,
        };
    }),
    getShifts: () => getCached('shifts', async () => {
        const { data, error } = await supabase.from('attendance_shifts')
            .select('shift_code, shift_name, max_clock_in_time, min_clock_out_time, is_active')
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
            .select('shift_code, shift_name, max_clock_in_time, min_clock_out_time, is_active')
            .eq('shift_code', effectiveCode).limit(1).maybeSingle();
        if (shiftError) throw shiftError;
        return {
            ...(override || {}),
            ...shift,
            shift_code: effectiveCode,
            max_clock_in_time: effectiveCode === 'PART_TIME' ? null : shift?.max_clock_in_time,
        };
    },
    getTodayAttendance: async (courierId, date = getWibDateString()) => {
        const { data, error } = await supabase.from('courier_attendances')
            .select('id, courier_id, attendance_date, shift_code, scheduled_max_time, scheduled_min_clock_out_time, required_work_minutes, clock_in_at, clock_out_at, is_auto_clocked_out, total_work_minutes, work_shortfall_minutes, applied_shortfall_fine_per_hour, calculated_shortfall_fine_amount, work_shortfall_fine_amount, status, early_clock_in_status, early_clock_in_reason, late_minutes, late_fine_amount, calculated_fine_amount, is_fine_overridden, fine_override_reason, courier_notes')
            .eq('courier_id', courierId).eq('attendance_date', date).limit(1).maybeSingle();
        if (error) throw error;
        return data;
    },
    getAttendanceHistory: async (courierId, limit = 31) => {
        const { data, error } = await supabase.from('courier_attendances')
            .select('id, courier_id, attendance_date, shift_code, scheduled_max_time, scheduled_min_clock_out_time, required_work_minutes, clock_in_at, clock_out_at, is_auto_clocked_out, total_work_minutes, work_shortfall_minutes, work_shortfall_fine_amount, status, early_clock_in_status, early_clock_in_reason, late_minutes, late_fine_amount, calculated_fine_amount, is_fine_overridden, fine_override_reason, courier_notes')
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
        const [couriers, attendanceResult, leaveResult, shifts] = await Promise.all([
            attendanceService.getCouriers(limit),
            supabase.from('courier_attendances').select('id, courier_id, attendance_date, shift_code, scheduled_max_time, scheduled_min_clock_out_time, required_work_minutes, clock_in_at, clock_out_at, is_auto_clocked_out, total_work_minutes, work_shortfall_minutes, work_shortfall_fine_amount, status, early_clock_in_status, early_clock_in_reason, late_minutes, late_fine_amount, calculated_fine_amount, is_fine_overridden, fine_override_reason, courier_notes').eq('attendance_date', date).order('courier_id').limit(limit),
            supabase.from('courier_leave_requests').select('id, courier_id, start_date, end_date, leave_type, reason, status, reviewed_by, reviewed_at, admin_notes').lte('start_date', date).gte('end_date', date).eq('status', 'approved').limit(limit),
            attendanceService.getShifts(),
        ]);
        if (attendanceResult.error) throw attendanceResult.error;
        if (leaveResult.error) throw leaveResult.error;
        const maxTimeByShift = (shifts || []).reduce((result, item) => {
            result[String(item.shift_code || '').toUpperCase()] = item.max_clock_in_time;
            return result;
        }, {});
        const attendances = (attendanceResult.data || []).map((attendance) => ({
            ...attendance,
            scheduled_max_time: String(attendance.shift_code || '').toUpperCase() === 'PART_TIME'
                ? null
                : (maxTimeByShift[String(attendance.shift_code || '').toUpperCase()] || attendance.scheduled_max_time || null),
        }));
        return { couriers, attendances, activeLeaves: leaveResult.data || [] };
    },
    getWeeklyAttendances: async (weekStartDate, weekEndDate, limit = 2000) => {
        const { data, error } = await supabase.from('courier_attendances')
            .select('id, courier_id, attendance_date, clock_in_at, clock_out_at, is_auto_clocked_out, total_work_minutes, late_minutes')
            .gte('attendance_date', weekStartDate).lte('attendance_date', weekEndDate)
            .order('attendance_date').limit(limit);
        if (error) throw error;
        return data || [];
    },
    getWeeklyLeaveRequests: (adminId, weekStartDate, weekEndDate) => callRpc('rpc_superadmin_get_weekly_approved_leaves', {
        p_admin_id: adminId, p_week_start: weekStartDate, p_week_end: weekEndDate,
    }),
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
        const { data, error } = await supabase.from('courier_weekly_settlements').select('id, courier_id, week_start_date, week_end_date, completed_orders_count, gross_delivery_fee, admin_fee_percent, admin_fee_amount, total_attendance_days, total_work_minutes, total_sick_days, total_cuti_days, total_libur_izin_days, total_late_days, total_late_minutes, total_late_fines, total_shortfall_minutes, total_work_shortfall_fines, manual_adjustment_amount, manual_adjustment_notes, total_deduction_amount, net_courier_earning, settlement_status, is_locked, payslip_number, settled_at, paid_at, paid_by, paid_by_name, courier_name_snapshot, courier_phone_snapshot, courier_shift_snapshot, courier_bank_snapshot').eq('week_start_date', weekStartDate).eq('week_end_date', weekEndDate).limit(limit);
        if (error) throw error;
        return data || [];
    },
    saveWeeklySettlements: async (adminId, settlements) => {
        const settlementPayload = settlements.map((settlement) => ({
            ...settlement,
            total_shortfall_minutes: settlement.total_shortfall_minutes ?? 0,
            total_work_shortfall_fines: settlement.total_work_shortfall_fines ?? 0,
        }));
        const rpcResult = await supabase.rpc('rpc_superadmin_save_weekly_settlement', {
            p_admin_id: adminId,
            p_settlements: settlementPayload,
        });
        if (!rpcResult.error) return rpcResult.data;
        const { data, error } = await supabase.from('courier_weekly_settlements')
            .upsert(settlementPayload, { onConflict: 'courier_id,week_start_date,week_end_date' })
            .select('id, courier_id, week_start_date, week_end_date, settlement_status').limit(settlements.length);
        if (error) throw error;
        return data || [];
    },
    upsertWeeklySettlement: async (payload, adminId) => attendanceService.saveWeeklySettlements(adminId, [payload]),
};

export default attendanceService;