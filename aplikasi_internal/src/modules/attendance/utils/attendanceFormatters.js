const WIB_TIME_ZONE = 'Asia/Jakarta';
const WEEKDAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const asNumber = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;

export const formatRupiah = (amount) => new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
}).format(asNumber(amount));

export const formatDuration = (minutes) => {
    const totalMinutes = Math.max(0, Math.round(asNumber(minutes)));
    const hours = Math.floor(totalMinutes / 60);
    const remainingMinutes = totalMinutes % 60;
    if (!hours) return `${remainingMinutes} menit`;
    if (!remainingMinutes) return `${hours} jam`;
    return `${hours} jam ${remainingMinutes} menit`;
};

export const getLiveWorkMinutes = (attendance, nowMs = Date.now()) => {
    if (attendance?.clock_in_at && attendance?.clock_out_at === null) {
        return Math.max(1, Math.floor((nowMs - new Date(attendance.clock_in_at).getTime()) / 60000));
    }
    return asNumber(attendance?.total_work_minutes);
};

export const formatWibTime = (value, options = {}) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', {
        timeZone: WIB_TIME_ZONE, hour: '2-digit', minute: '2-digit', ...options,
    }).format(date);
};

export const formatWibDate = (value) => {
    if (!value) return '-';
    const date = new Date(`${value}T00:00:00+07:00`);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', {
        timeZone: WIB_TIME_ZONE, weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
    }).format(date);
};

export const getWibDateString = (value = new Date()) => new Intl.DateTimeFormat('en-CA', {
    timeZone: WIB_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(value));

export const getWeekRange = (value = new Date()) => {
    const dateString = getWibDateString(value);
    const [year, month, day] = dateString.split('-').map(Number);
    const wibDate = new Date(Date.UTC(year, month - 1, day));
    const dayOfWeek = wibDate.getUTCDay();
    const start = new Date(wibDate);
    start.setUTCDate(start.getUTCDate() - dayOfWeek);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    const toDateString = (date) => date.toISOString().slice(0, 10);
    return { weekStartDate: toDateString(start), weekEndDate: toDateString(end) };
};

export const getWibWeekdayName = (value = new Date()) => {
    const dateString = getWibDateString(value);
    const [year, month, day] = dateString.split('-').map(Number);
    return WEEKDAY_NAMES[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
};

export { WIB_TIME_ZONE };