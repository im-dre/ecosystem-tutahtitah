import { useState, useEffect, useMemo, useCallback } from "react";
//  [TUGAS 1] Import Supabase dari npm (menggantikan CDN jsdelivr)
import { supabase, createTempSupabaseClient } from "./lib/supabase";
//  [TUGAS 1] Import Firebase dari lib (menggantikan hardcoded config)
import toast, { Toaster } from 'react-hot-toast';
import Swal from 'sweetalert2';
//  [TUGAS 1] Import helper functions dari utils
import {
    getDurationMins, formatDurLabel,
    isWithinPeriod,
    parseJastipItemsObjects,
    parseOjekDetails, parseKirimDetails, parseTitipanObjects
} from "./utils/helpers";
//  [LEVEL 2 #6] Generator struk canvas dipindahkan ke utils
import { generateReceiptBlob } from "./utils/receiptGenerator";
//  [TUGAS 1] Import komponen UI dari components/
import NotifToast from "./components/ui/NotifToast";
import ImageLightbox from "./components/ui/ImageLightbox";
import EditOrderModal from "./components/modals/EditOrderModal";
import EditTitipanModal from "./components/modals/EditTitipanModal";
import ReportAttachmentModal from "./components/modals/ReportAttachmentModal";
import HrModal from "./components/modals/HrModal";
import ManualOrderModal from "./components/modals/ManualOrderModal";
import EditCustomerModal from "./components/modals/EditCustomerModal";
import KendalaModal from "./components/modals/KendalaModal";
import CourierSettingsModal from "./components/modals/CourierSettingsModal";
import ResetPinModal from "./components/modals/ResetPinModal";
import EditOngkirModal from "./components/modals/EditOngkirModal";
import MonitoringChatModal from "./components/modals/MonitoringChatModal";
import AdminNav from "./components/admin/AdminNav";
import CourierNav from "./components/courier/CourierNav";
import InternalChatList from "./components/chat/InternalChatList";
import InternalChatRoom from "./components/chat/InternalChatRoom";
import useLiveChat from "./hooks/useLiveChat";
//  [LEVEL 2 #7] Halaman Login di-extract ke pages/
import LoginPage from "./pages/LoginPage";
//  [LEVEL 2 #8] Tab Profil Kurir di-extract ke pages/courier/
import CourierProfilTab from "./pages/courier/CourierProfilTab";
// Tab Pelanggaran Kurir telah dipindah ke dalam CourierAnalitikTab
// [LEVEL 3 #14] Tab Riwayat dan Analitik Kurir di-extract ke pages/courier/
import CourierRiwayatTab from "./pages/courier/CourierRiwayatTab";
import CourierAnalitikTab from "./pages/courier/CourierAnalitikTab";
// [LEVEL 4 #16] Tab Tugas Aktif Kurir di-extract ke pages/courier/
import CourierTugasAktifTab from "./pages/courier/CourierTugasAktifTab";
//  [LEVEL 2 #10] Tab Manajemen Tim/HRD Admin di-extract ke pages/admin/
import AdminTimTab from "./pages/admin/AdminTimTab";
// [LEVEL 3 #11] Tab Manajemen Publik (Portal UMKM & Testimoni) di-extract ke pages/admin/
import AdminPortalTab from "./pages/admin/AdminPortalTab";
// [LEVEL 3 #12] Tab Riwayat Admin di-extract ke pages/admin/
import AdminRiwayatTab from "./pages/admin/AdminRiwayatTab";
// [LEVEL 3 #13] Tab Laporan & Analitik Admin di-extract ke pages/admin/
import AdminLaporanTab from "./pages/admin/AdminLaporanTab";
// [LEVEL 4 #15] Tab Operasional Admin di-extract ke pages/admin/
import AdminOperasionalTab from "./pages/admin/AdminOperasionalTab";
import DailyAttendanceMonitor from "./modules/attendance/admin/DailyAttendanceMonitor";
import WeeklyPayrollSettlement from "./modules/attendance/admin/WeeklyPayrollSettlement";
import LeaveApprovalManager from "./modules/attendance/admin/LeaveApprovalManager";
import AttendanceSettingsPanel from "./modules/attendance/admin/AttendanceSettingsPanel";
import AdminMasterAttendanceTab from "./pages/admin/AdminMasterAttendanceTab";
import BusinessPaymentSettings from "./pages/admin/BusinessPaymentSettings";
import CourierAttendanceTab from "./modules/attendance/courier/CourierAttendanceTab";

const NOTIF_SOUND_URL = import.meta.env.VITE_NOTIF_SOUND_URL || "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3";

const useDebounce = (value, delay) => {
    const [debouncedValue, setDebouncedValue] = useState(value);

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedValue(value), delay);
        return () => window.clearTimeout(timer);
    }, [value, delay]);

    return debouncedValue;
};

const normalizeHistorySearch = (value) => value.trim().replace(/\s+/g, ' ');

const escapePostgrestIlikeValue = (value) => value.replace(/[\\%_(),]/g, '\\$&');

export default function App() {
    const [user, setUser] = useState(null);

    const [courierProfile, setCourierProfile] = useState(null);
    // [isEditingCourierProfile, courierProfileForm, showCourierPin, isSavingCourierProfile
    //  dipindahkan sebagai state lokal ke src/pages/courier/CourierProfilTab.jsx]


    // 1. Taruh detektor ini di bagian atas komponen sebelum return
    const currentHost = window.location.hostname;
    const isKurirApp = currentHost.includes('kurir');

    // STATE LOGIN
    const [emailInput, setEmailInput] = useState("");
    const [pinInput, setPinInput] = useState("");
    const [isLoggingIn, setIsLoggingIn] = useState(false);

    // STATE UNTUK FIRST TIME SETUP (BOS ADMIN PERTAMA)
    const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
    const [isSetupMode, setIsSetupMode] = useState(false);

    const [notif, setNotif] = useState({ message: "", type: "" });
    const [loading, setLoading] = useState(false);

    const [allOrders, setAllOrders] = useState([]);
    const [groupAssignments, setGroupAssignments] = useState({});
    const [groupAssignmentLoading, setGroupAssignmentLoading] = useState({});
    const [courierGroupAssignments, setCourierGroupAssignments] = useState([]);
    const [courierGroupAssignmentsLoading, setCourierGroupAssignmentsLoading] = useState(false);
    const [submittingGroupBillId, setSubmittingGroupBillId] = useState(null);
    const [updatingGroupFeeId, setUpdatingGroupFeeId] = useState(null);
    const [adminHistoricalOrders, setAdminHistoricalOrders] = useState([]);
    const [courierHistoricalOrders, setCourierHistoricalOrders] = useState([]);
    const [isFetchingHistory, setIsFetchingHistory] = useState(false);
    const [couriersList, setCouriersList] = useState([]);
    const [customersList, setCustomersList] = useState([]);
    const [courierRatingStats, setCourierRatingStats] = useState({});
    const [orderRatings, setOrderRatings] = useState({});

    const [adminProfitShare, setAdminProfitShare] = useState(10);
    const [kasShare, setKasShare] = useState(10);

    // === STATE TOGGLE BUKA/TUTUP CUSTOM ORDER ===
    const [isCustomOrderOpen, setIsCustomOrderOpen] = useState(true);
    const [isTogglingCustomOrder, setIsTogglingCustomOrder] = useState(false);
    const [customOrderMerchantId, setCustomOrderMerchantId] = useState(null);

    const [adminMainTab, setAdminMainTab] = useState('operasional');
    const [adminTimSubTab, setAdminTimSubTab] = useState('members');
    const [adminOperasionalTab, setAdminOperasionalTab] = useState('pending');
    const [adminOperasionalSubTab, setAdminOperasionalSubTab] = useState('Semua');
    const [courierTugasSubTab, setCourierTugasSubTab] = useState('Semua');
    const [adminFilterPeriod, setAdminFilterPeriod] = useState('month');
    const [adminFilterStartDate, setAdminFilterStartDate] = useState('');
    const [adminFilterEndDate, setAdminFilterEndDate] = useState('');
    const [adminChartGrouping, setAdminChartGrouping] = useState('daily');

    const [adminHistorySearch, setAdminHistorySearch] = useState('');
    const [adminHistoryLimit, setAdminHistoryLimit] = useState(10);
    const [courierHistoryLimit, setCourierHistoryLimit] = useState(10);
    const normalizedAdminHistorySearch = normalizeHistorySearch(adminHistorySearch);
    const debouncedAdminHistorySearch = useDebounce(normalizedAdminHistorySearch, 500);
    const [courierHistorySearch, setCourierHistorySearch] = useState('');
    const normalizedCourierHistorySearch = normalizeHistorySearch(courierHistorySearch);
    const debouncedCourierHistorySearch = useDebounce(normalizedCourierHistorySearch, 500);
    const resetAdminHistoryLimit = useCallback((setter) => (value) => {
        setAdminHistoryLimit(10);
        setter(value);
    }, []);
    const updateAdminHistorySearch = resetAdminHistoryLimit(setAdminHistorySearch);
    const updateAdminFilterPeriod = resetAdminHistoryLimit(setAdminFilterPeriod);
    const updateAdminFilterStartDate = resetAdminHistoryLimit(setAdminFilterStartDate);
    const updateAdminFilterEndDate = resetAdminHistoryLimit(setAdminFilterEndDate);

    const resetCourierHistoryLimit = useCallback((setter) => (value) => {
        setCourierHistoryLimit(10);
        setter(value);
    }, []);
    const updateCourierHistorySearch = resetCourierHistoryLimit(setCourierHistorySearch);

    const [adminAnalyticsOrders, setAdminAnalyticsOrders] = useState([]);
    const [courierAnalyticsOrders, setCourierAnalyticsOrders] = useState([]);

    // === STATE PENGADUAN (LAPORAN CUSTOMER) ===
    const [, setReportsData] = useState([]);
    const [, setIsFetchingReports] = useState(false);


    // === STATE & FUNGSI MANAJEMEN PUBLIK (PORTAL UMKM & TESTIMONI) ===
    const [portalTab, setPortalTab] = useState('umkm');
    const [searchVerifiedToko, setSearchVerifiedToko] = useState('');
    const [isPortalLoading] = useState(false);
    const [portalUmkmData, setPortalUmkmData] = useState([]);
    const [portalTestimoniData, setPortalTestimoniData] = useState([]); // Tambahin sekalian kalau belum ada
    const [isLoadingTestimoni, setIsLoadingTestimoni] = useState(false);

    // STATE UNTUK BUKA/TUTUP LIST PRODUK DI TAB TERVERIFIKASI
    const [expandedStores, setExpandedStores] = useState({});

    const toggleStoreProducts = (storeId) => {
        setExpandedStores(prev => ({
            ...prev,
            [storeId]: !prev[storeId]
        }));
    };

    // === FUNGSI LOAD & TOGGLE STATUS CUSTOM ORDER ===
    const loadCustomOrderStatus = useCallback(async () => {
        try {
            const { data, error } = await supabase
                .from('merchants')
                .select('id, operating_hours')
                .eq('is_custom_order', true)
                .maybeSingle();
            if (error || !data) return;
            setCustomOrderMerchantId(data.id);
            // Cek apakah ada hari yang is_open = true di operating_hours
            if (Array.isArray(data.operating_hours)) {
                const anyOpen = data.operating_hours.some(h => h.is_open === true || h.is_open === 'true' || h.is_open === 'on');
                setIsCustomOrderOpen(anyOpen);
            } else {
                setIsCustomOrderOpen(true); // Default buka jika belum diatur
            }
        } catch (e) {
            console.error('Error loading custom order status:', e);
        }
    }, []);

    const handleToggleCustomOrder = async () => {
        if (!customOrderMerchantId || isTogglingCustomOrder) return;
        setIsTogglingCustomOrder(true);
        const newStatus = !isCustomOrderOpen;
        try {
            const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
            const newOperatingHours = days.map(day => ({
                day,
                is_open: newStatus,
                open: '08:00',
                close: '21:00'
            }));
            const { error } = await supabase.rpc('admin_set_merchant_hours', {
                p_merchant_id: customOrderMerchantId,
                p_hours: newOperatingHours
            });
            if (error) throw error;
            setIsCustomOrderOpen(newStatus);
            toast.success(newStatus ? ' Layanan Custom Order DIBUKA!' : ' Layanan Custom Order DITUTUP!');
        } catch (e) {
            console.error('Error toggling custom order:', e);
            toast.error('Gagal mengubah status layanan.');
        } finally {
            setIsTogglingCustomOrder(false);
        }
    };

    const fetchReportsData = useCallback(async () => {
        setIsFetchingReports(true);
        try {
            const { data, error } = await supabase
                .from('reports')
                .select(`
                    id, customer_id, order_id, target_id, target_type, reason, status, admin_notes, resolution_action, forwarded_at, target_feedback, feedback_at, created_at,
                    orders ( id, raw_order_text, status, kendala_info, is_deleted, inputted_by )
                `)
                .order('created_at', { ascending: false })
                .limit(200);
            if (error) throw error;
            setReportsData(data || []);
        } catch (error) {
            console.error('Error fetching reports:', error);
            toast.error('Gagal mengambil data pengaduan');
        } finally {
            setIsFetchingReports(false);
        }
    }, []);

    const fetchCourierReportsData = useCallback(async (courierUser, updateCourierReports) => {
        if (!courierUser || courierUser.role !== 'courier') return;
        try {
            const { data, error } = await supabase
                .from('reports')
                .select(`
                    id, customer_id, order_id, target_id, target_type, reason, status, admin_notes, resolution_action, forwarded_at, target_feedback, feedback_at, created_at,
                    orders ( id, raw_order_text, status, kendala_info, is_deleted, inputted_by )
                `)
                .eq('target_id', courierUser.id)
                .eq('target_type', 'courier')
                .in('status', ['forwarded', 'resolved'])
                .order('created_at', { ascending: false })
                .limit(100);
            if (!error && data) updateCourierReports(data);
        } catch (e) {
            console.error(e);
        }
    }, []);

    const handleSubmitFeedback = async (reportId, feedbackText) => {
        if (!feedbackText.trim()) return toast.error("Feedback tidak boleh kosong");
        const toastId = toast.loading("Mengirim tanggapan...");
        try {
            const { error } = await supabase
                .from('reports')
                .update({
                    target_feedback: feedbackText,
                    feedback_at: new Date().toISOString()
                })
                .eq('id', reportId);

            if (error) throw error;
            toast.success("Tanggapan berhasil dikirim", { id: toastId });
            fetchCourierReportsData(user, setCourierReports);
        } catch (error) {
            console.error(error);
            toast.error("Gagal mengirim tanggapan", { id: toastId });
        }
    };

    const [adminFilterService, setAdminFilterService] = useState('all');
    const [adminFilterStatus, setAdminFilterStatus] = useState('all');
    const [adminFilterCourier, setAdminFilterCourier] = useState('all');
    const updateAdminFilterService = resetAdminHistoryLimit(setAdminFilterService);
    const updateAdminFilterStatus = resetAdminHistoryLimit(setAdminFilterStatus);
    const updateAdminFilterCourier = resetAdminHistoryLimit(setAdminFilterCourier);

    const [dispatchInputs, setDispatchInputs] = useState({});
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editOngkirModal, setEditOngkirModal] = useState({ isOpen: false, order: null, newOngkir: '' });
    const [isAttachmentModalOpen, setIsAttachmentModalOpen] = useState(false);
    const [attachmentOrder, setAttachmentOrder] = useState(null);
    const [editingOrder, setEditingOrder] = useState(null);

    // STATE BARU UNTUK BARIS DINAMIS EDITOR & FIELD CATATAN KHUSUS
    const [editLines, setEditLines] = useState([]);
    const [editNote, setEditNote] = useState("");

    const [isTitipanModalOpen, setIsTitipanModalOpen] = useState(false);
    const [editingTitipanOrder, setEditingTitipanOrder] = useState(null);
    const [titipanLines, setTitipanLines] = useState([""]);

    // Siapkan state editor saat modal dibuka, bukan di Effect, agar tidak memicu render berantai.
    const openEditOrderModal = (order) => {
            const rawText = order.raw_order_text || "";

            // 1. Tangkap Note secara cerdas (pisahkan dari teks utama)
            const noteMatch = rawText.match(/note:\s*([\s\S]*)/i);
            const extractedNote = noteMatch ? noteMatch[1].trim() : "";
            setEditNote(extractedNote);

            // 2. Ambil bagian belanjaan saja (bersihkan teks sebelum 'note:')
            let listPart = rawText.split(/note:/i)[0];

            // 3. Bersihkan kata-kata template bawaan agar tidak masuk baris tabel
            listPart = listPart.replace(/format belanja\/jastip:/ig, '');
            listPart = listPart.replace(/list belanjaan secara spesifik:/ig, '');

            // 4. Pecah per baris dan buang baris kosong
            const filteredLines = listPart.split('\n')
                .map(line => line.trim())
                .filter(line => {
                    if (line.length === 0) return false;
                    if (/^\d+\.?$/.test(line)) return false; // Abaikan jika cuma angka urutan
                    return true;
                });

            setEditLines(filteredLines);
            setEditingOrder({ id: order.id, text: rawText, status: order.status, kendala_info: order.kendala_info });
            setIsEditModalOpen(true);
    };

    const openEditTitipanModal = (order) => {
            const rawText = order.raw_order_text || "";
            const existing = parseTitipanObjects(rawText);
            setTitipanLines(existing.length > 0 ? existing.map(item => item.name) : [""]);
            setEditingTitipanOrder({ id: order.id, text: rawText });
            setIsTitipanModalOpen(true);
    };

    // FUNGSI KENDALI BARIS
    const handleEditLineChange = (idx, val) => {
        const newLines = [...editLines];
        newLines[idx] = val;
        setEditLines(newLines);
    };
    const handleAddEditLine = () => setEditLines([...editLines, '']);
    const handleRemoveEditLine = (idx) => {
        const newLines = [...editLines];
        newLines.splice(idx, 1);
        setEditLines(newLines);
    };

    const handleTitipanLineChange = (idx, value) => setTitipanLines(prev => { const n = [...prev]; n[idx] = value; return n; });
    const handleAddTitipanLine = () => setTitipanLines(prev => [...prev, ""]);
    const handleRemoveTitipanLine = (idx) => setTitipanLines(prev => prev.length === 1 ? [""] : prev.filter((_, i) => i !== idx));

    const [isManualModalOpen, setIsManualModalOpen] = useState(false);
    const [manualForm, setManualForm] = useState({ name: '', wa: '', address: '', text: '', type: 'Belanja', fee: '', courier: '', customerId: null });
    const [manualImages, setManualImages] = useState([]); // BERUBAH JADI ARRAY
    const [isUploadingManual, setIsUploadingManual] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState(null);
    const [isSavingCustomer, setIsSavingCustomer] = useState(false);
    const [customerEditKey, setCustomerEditKey] = useState(0);

    // HACK: Lightbox Slider Data
    const [lightboxData, setLightboxData] = useState({ urls: [], index: 0 });
    const setLightboxImg = (urlStr) => {
        if (!urlStr) setLightboxData({ urls: [], index: 0 });
        else setLightboxData({ urls: urlStr.split(','), index: 0 });
    };

    const [courierMainTab, setCourierMainTab] = useState('tugas');
    const [courierFilterPeriod, setCourierFilterPeriod] = useState('month');
    const [courierChartPeriod, setCourierChartPeriod] = useState('daily');
    const [courierReports, setCourierReports] = useState([]);
    const [courierFilterStartDate, setCourierFilterStartDate] = useState('');
    const [courierFilterEndDate, setCourierFilterEndDate] = useState('');
    const [courierFilterService, setCourierFilterService] = useState('all');
    const updateCourierFilterPeriod = resetCourierHistoryLimit(setCourierFilterPeriod);
    const updateCourierFilterStartDate = resetCourierHistoryLimit(setCourierFilterStartDate);
    const updateCourierFilterEndDate = resetCourierHistoryLimit(setCourierFilterEndDate);
    const updateCourierFilterService = resetCourierHistoryLimit(setCourierFilterService);

    // STATE MANAJEMEN TIM (HRD)
    const [allEmployees, setAllEmployees] = useState([]);
    const [isHrModalOpen, setIsHrModalOpen] = useState(false);
    const [hrForm, setHrForm] = useState({ id: null, role: 'courier', full_name: '', email: '', phone: '', pin: '', bank_name: '', account_number: '', bank_name_2: '', account_number_2: '' });
    const [isSubmittingHr, setIsSubmittingHr] = useState(false);
    const [hrSearch, setHrSearch] = useState(''); // STATE BARU: Wadah ketikan pencarian admin

    // ========================================================
    // STATE & FUNGSI: PENGATURAN AKUN KURIR & LUPA PIN
    // ========================================================
    const [isCourierSettingsOpen, setIsCourierSettingsOpen] = useState(false);
    const [courierSettingsForm, setCourierSettingsForm] = useState({
        phone: '', bank_name: '', account_number: '', bank_name_2: '', account_number_2: '',
        current_pin: '', new_pin: '', confirm_pin: ''
    });
    const [isSubmittingCourierSettings, setIsSubmittingCourierSettings] = useState(false);

    // STATE UNTUK MODAL SETEL PIN BARU (DARI EMAIL RESET)
    const [isResetPasswordModalOpen, setIsResetPasswordModalOpen] = useState(
        () => window.location.hash.includes('type=recovery')
    );
    const [resetPinForm, setResetPinForm] = useState({ new_pin: '', confirm_pin: '' });
    const [isSubmittingResetPin, setIsSubmittingResetPin] = useState(false);

    // Auto-deteksi jika user datang dari Link Reset Email Supabase
    useEffect(() => {
        // Listener Auth menangani link recovery yang diproses setelah aplikasi dimuat.
        const { data: authListener } = supabase.auth.onAuthStateChange(async (event) => {
            if (event === 'PASSWORD_RECOVERY') {
                setIsResetPasswordModalOpen(true);
            }
        });

        return () => {
            authListener?.subscription?.unsubscribe();
        };
    }, []);

    // Submit Perubahan PIN Baru dari Link Email
    const handleSaveNewResetPin = async (e) => {
        e.preventDefault();
        if (resetPinForm.new_pin.length < 6) return showNotif("PIN minimal 6 karakter/angka!", "error");
        if (resetPinForm.new_pin !== resetPinForm.confirm_pin) return showNotif("Konfirmasi PIN tidak cocok!", "error");

        setIsSubmittingResetPin(true);
        const toastId = toast.loading("Memperbarui PIN kamu...");

        try {
            // 1. Update password di Supabase Auth
            const { data: authData, error: authErr } = await supabase.auth.updateUser({
                password: resetPinForm.new_pin
            });
            if (authErr) throw authErr;

            // 2. Update PIN di tabel employees
            if (authData?.user) {
                await supabase
                    .from('employees')
                    .update({ pin: resetPinForm.new_pin })
                    .eq('auth_id', authData.user.id);
            }

            toast.success("PIN berhasil diubah! Silakan login dengan PIN baru.", { id: toastId });
            setIsResetPasswordModalOpen(false);

            // Bersihkan Hash dari URL & Logout biar login ulang pakai PIN baru
            window.history.replaceState(null, null, window.location.pathname);
            await supabase.auth.signOut();
            setUser(null);
        } catch (err) {
            toast.error(`Gagal reset PIN: ${err.message}`, { id: toastId });
        } finally {
            setIsSubmittingResetPin(false);
        }
    };


    // Terima form dari CourierProfilTab, return true kalau sukses (untuk nutup edit mode di tab)
    const saveCourierProfile = async (f) => {
        const toastId = toast.loading("Menyimpan profil...");
        try {
            if (f.pin && f.pin.length < 6) { showNotif("PIN minimal 6 karakter/angka!", "error"); toast.dismiss(toastId); return false; }

            if (f.pin !== courierProfile.pin) {
                const { error: authUpdateError } = await supabase.rpc('update_employee_password', { user_id: courierProfile.auth_id, new_password: f.pin });
                if (authUpdateError) throw new Error(`Gagal update PIN di sistem: ${authUpdateError.message}`);
            }
            if (f.email.trim() !== courierProfile.email) {
                const { error: authEmailError } = await supabase.rpc('update_employee_email', { user_id: courierProfile.auth_id, new_email: f.email.trim() });
                if (authEmailError) throw new Error(`Gagal update email: ${authEmailError.message}`);
            }

            const { error: updateError } = await supabase.from('employees').update({
                full_name: f.full_name,
                email: f.email.trim(),
                phone: f.phone,
                pin: f.pin,
                bank_name: f.bank_name || null,
                account_number: f.account_number || null,
                bank_name_2: f.bank_name_2 || null,
                account_number_2: f.account_number_2 || null
            }).eq('id', user.id);

            if (updateError) throw updateError;

            // Perbarui local state
            setUser(prev => ({ ...prev, name: f.full_name }));
            setCourierProfile(prev => ({ ...prev, ...f, email: f.email.trim() }));
            toast.success("Profil berhasil diperbarui!", { id: toastId });
            return true;
        } catch (err) {
            toast.error(`Gagal menyimpan: ${err.message}`, { id: toastId });
            return false;
        }
    };


    const toggleCourierOnlineStatus = async (currentStatus) => {
        if (!user || user.role !== 'courier') return;

        const newStatus = !currentStatus;

        if (newStatus === false) {
            const activeOrders = allOrders.filter(o => (o.status === 'processing' || o.status === 'hold' || o.status === 'delivering') && o.assigned_courier_id === user.id);
            if (activeOrders.length > 0) {
                return showNotif("Selesaikan dulu semua orderan yang masih jalan sebelum Offline!", "error");
            }
        }

        setCouriersList(prev => prev.map(c => c.id === user.id ? { ...c, is_online: newStatus } : c));

        try {
            const { error } = await supabase.from('employees').update({ is_online: newStatus }).eq('id', user.id);
            if (error) throw error;
            showNotif(`Status berhasil diubah menjadi ${newStatus ? 'ONLINE' : 'OFFLINE'}`, "success");
        } catch (err) {
            console.error("Gagal update status online:", err);
            setCouriersList(prev => prev.map(c => c.id === user.id ? { ...c, is_online: currentStatus } : c));
            showNotif("Gagal merubah status", "error");
        }
    };

    const handleCourierAttendanceOnlineChange = (isOnline) => {
        setUser(prev => prev ? { ...prev, is_online: isOnline } : prev);
        setCourierProfile(prev => prev ? { ...prev, is_online: isOnline } : prev);
        setCouriersList(prev => prev.map(courier => courier.id === user?.id ? { ...courier, is_online: isOnline } : courier));
    };

    const submitCourierSettings = async (e) => {
        e.preventDefault();
        const f = courierSettingsForm;
        if (f.new_pin || f.confirm_pin) {
            if (f.new_pin.length < 6) return showNotif("PIN baru minimal 6 karakter/angka!", "error");
            if (f.new_pin !== f.confirm_pin) return showNotif("Konfirmasi PIN baru tidak cocok!", "error");
        }
        setIsSubmittingCourierSettings(true);
        const toastId = toast.loading("Memperbarui data profil...");
        try {
            const { data: empData, error: fetchErr } = await supabase.from('employees').select('auth_id, pin').eq('id', user.id).maybeSingle();
            if (fetchErr) throw fetchErr;

            const finalPin = f.new_pin ? f.new_pin : empData.pin;
            if (f.new_pin) {
                const { error: authUpdateError } = await supabase.rpc('update_employee_password', { user_id: empData.auth_id, new_password: f.new_pin });
                if (authUpdateError) throw new Error(`Gagal update Auth: ${authUpdateError.message}`);
            }
            const { error: updateError } = await supabase.from('employees').update({
                phone: f.phone, pin: finalPin, bank_name: f.bank_name || null, account_number: f.account_number || null,
                bank_name_2: f.bank_name_2 || null, account_number_2: f.account_number_2 || null
            }).eq('id', user.id);

            if (updateError) throw updateError;
            setCourierProfile(prev => prev ? {
                ...prev,
                phone: f.phone,
                pin: finalPin,
                bank_name: f.bank_name || null,
                account_number: f.account_number || null,
                bank_name_2: f.bank_name_2 || null,
                account_number_2: f.account_number_2 || null
            } : prev);
            toast.success("Profil & PIN berhasil diperbarui!", { id: toastId });
            setIsCourierSettingsOpen(false);
        } catch (err) { toast.error(`Gagal menyimpan: ${err.message}`, { id: toastId }); } finally { setIsSubmittingCourierSettings(false); }
    };

    const handleForgotPassword = async () => {
        // 1. Munculin pop-up minta email
        const { value: email } = await Swal.fire({
            title: ' Lupa PIN Login?',
            text: 'Masukkan email terdaftar kamu. Link reset password akan dikirim ke email:',
            input: 'email',
            inputPlaceholder: 'email@tutahtitah.id',
            showCancelButton: true,
            confirmButtonText: 'Kirim Link Reset',
            cancelButtonText: 'Batal',
            confirmButtonColor: '#004aad'
        });

        // Kalau user klik batal atau form kosong, berhentiin proses
        if (!email) return;

        const toastId = toast.loading("Sending reset link...");

        try {
            // 2. Ambil root domain saat ini secara dinamis (https://admin... atau https://kurir...)
            const currentUrl = window.location.origin;

            // 3. Tembak ke Supabase dengan redirectTo yang bener
            const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
                redirectTo: currentUrl // <--- Ini yang bikin HP gak nyasar ke localhost lagi!
            });

            if (error) throw error;

            toast.success("Link reset PIN dikirim! Cek folder Inbox/Spam email kamu.", { id: toastId });
        } catch (err) {
            toast.error(`Gagal: ${err.message}`, { id: toastId });
        }
    };
    // ========================================================

    const [jastipPrices, setJastipPrices] = useState(() => {
        try { return JSON.parse(localStorage.getItem('tutahJastipPrices')) || {}; } catch { return {}; }
    });
    const [jastipChecked, setJastipChecked] = useState(() => {
        try { return JSON.parse(localStorage.getItem('tutahJastipChecked')) || {}; } catch { return {}; }
    });

    const [isKendalaModalOpen, setIsKendalaModalOpen] = useState(false);
    const [kendalaForm, setKendalaForm] = useState({ id: null, type: '', text: '', jastipItems: [] });

    const updateJastipPrice = (orderId, idx, value) => {
        const newPrices = { ...jastipPrices, [`${orderId}_${idx}`]: value };
        setJastipPrices(newPrices);
        localStorage.setItem('tutahJastipPrices', JSON.stringify(newPrices));
    };
    const updateJastipChecked = (orderId, idx, isChecked) => {
        const newChecked = { ...jastipChecked, [`${orderId}_${idx}`]: isChecked };
        setJastipChecked(newChecked);
        localStorage.setItem('tutahJastipChecked', JSON.stringify(newChecked));
    };


    // [Helper functions dipindahkan ke src/utils/helpers.js]


    const showNotif = (message, type) => { setNotif({ message, type }); setTimeout(() => setNotif({ message: "", type: "" }), 3000); };
    const requestNotificationPermission = useCallback(() => { if ("Notification" in window && Notification.permission !== "granted" && Notification.permission !== "denied") Notification.requestPermission(); }, []);
    const playAlertSound = () => { try { new Audio(NOTIF_SOUND_URL).play().catch(() => undefined); } catch { /* Browser tidak mendukung audio. */ } };
    const showPushNotification = (title, body) => { if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body, icon: "/logo-tutahtitah-biru.webp" }); };

    // =======================================================================
    // SUPABASE AUTH & SESSION MANAGEMENT
    // =======================================================================

    // Cek apakah belum ada Admin sama sekali di database (Untuk First Time Setup)
    const checkInitialSetup = useCallback(async () => {
        try {
            const { count, error } = await supabase.from('employees').select('id', { count: 'exact', head: true }).eq('role', 'admin');
            if (!error && count === 0) {
                setNeedsInitialSetup(true);
            } else {
                setNeedsInitialSetup(false);
                setIsSetupMode(false);
            }
        } catch (err) { console.error("Error checking setup:", err); }
    }, []);

    const handleLogout = useCallback(async () => {
        await supabase.auth.signOut();
        setUser(null);
        setAllOrders([]);
    }, []);

    useEffect(() => {
        let isMounted = true;
        const initialize = async () => {
            await checkInitialSetup();
        };
        const fetchUserProfile = async (authId) => {
            try {
                const { data, error } = await supabase.from('employees').select('id, auth_id, full_name, role, is_super_admin').eq('auth_id', authId).maybeSingle();
                if (!isMounted) return;
                if (data && !error) {
                    setUser({ role: data.role, name: data.full_name, id: data.id, auth_id: authId, is_super_admin: data.is_super_admin });
                    requestNotificationPermission();
                } else {
                    void handleLogout();
                }
            } catch (err) { console.error("Error fetching profile:", err); }
        };
        const bootstrapTimer = window.setTimeout(() => { void initialize(); }, 0);

        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session) {
                void loadCustomOrderStatus();
                void fetchUserProfile(session.user.id);
            }
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session) {
                void loadCustomOrderStatus();
                void fetchUserProfile(session.user.id);
            } else {
                setUser(null);
            }
        });

        return () => { isMounted = false; window.clearTimeout(bootstrapTimer); subscription.unsubscribe(); };
    }, [checkInitialSetup, handleLogout, loadCustomOrderStatus, requestNotificationPermission]);

    const handleLogin = async (e) => {
        e.preventDefault();
        if (!emailInput || !pinInput) return showNotif("Email dan PIN wajib diisi!", "error");
        setIsLoggingIn(true);

        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: emailInput.trim(),
                password: pinInput
            });

            if (error) {
                showNotif("Email atau PIN Salah!", "error");
                setIsLoggingIn(false);
                return;
            }

            // SINKRONISASI PIN: Jika user mereset password via email (Supabase Auth),
            // pin di tabel 'employees' mungkin masih yang lama. Kita update otomatis agar sinkron.
            if (data?.user) {
                const { data: empData } = await supabase.from('employees').select('pin').eq('auth_id', data.user.id).maybeSingle();
                if (empData && empData.pin !== pinInput) {
                    await supabase.from('employees').update({ pin: pinInput }).eq('auth_id', data.user.id);
                }
            }

            showNotif(`Login berhasil! Memuat sistem...`, "success");
            setEmailInput("");
            setPinInput("");
        } catch {
            showNotif(`Sistem Error`, "error");
        } finally {
            setIsLoggingIn(false);
        }
    };

    // FORCE DEFAULT TAB KE TUGAS KETIKA USER LOGIN
    const openEditEmployee = (emp) => {
        setHrForm({
            id: emp.id, role: emp.role, full_name: emp.full_name, email: emp.email || '',
            phone: emp.phone || '', pin: emp.pin, bank_name: emp.bank_name || '',
            account_number: emp.account_number || '', bank_name_2: emp.bank_name_2 || '', account_number_2: emp.account_number_2 || ''
        });
        setIsHrModalOpen(true);
    };

    const handleDeleteEmployee = async (empId, empName) => {
        const confirmDelete = window.confirm(`Yakin mau MENCABUT AKSES login untuk ${empName}?\n\n(Catatan: Data riwayat ordernya tetap aman, tapi dia tidak bisa login lagi)`);
        if (!confirmDelete) return;

        try {
            const randomPin = `BANNED_${crypto.randomUUID()}`;
            const { error } = await supabase.from('employees').update({ pin: randomPin }).eq('id', empId);
            if (error) throw error;
            setAllEmployees(prev => prev.map(employee => employee.id === empId ? { ...employee, pin: randomPin } : employee));
            setCouriersList(prev => prev.map(courier => courier.id === empId ? { ...courier, pin: randomPin } : courier));
            showNotif(`Akses ${empName} berhasil dicabut!`, "success");
        } catch (err) { showNotif(`Gagal hapus: ${err.message}`, "error"); }
    };

    const handleRestoreEmployee = async (empId, empName) => {
        const newPin = window.prompt(`Masukkan PIN baru (min 6 angka) untuk MENGAKTIFKAN KEMBALI ${empName}:`);
        if (!newPin || newPin.length < 6) {
            if (newPin !== null) showNotif("Gagal: PIN minimal 6 angka/huruf!", "error");
            return;
        }

        try {
            const { error } = await supabase.from('employees').update({ pin: newPin }).eq('id', empId);
            if (error) throw error;
            setAllEmployees(prev => prev.map(employee => employee.id === empId ? { ...employee, pin: newPin } : employee));
            setCouriersList(prev => prev.map(courier => courier.id === empId ? { ...courier, pin: newPin } : courier));
            showNotif(`Akses ${empName} berhasil diaktifkan kembali!`, "success");
        } catch (err) { showNotif(`Gagal mengaktifkan: ${err.message}`, "error"); }
    };

    const submitRegisterEmployee = async (isInitialSetup = false) => {
        const f = hrForm;

        if (!f.email || !f.pin || !f.full_name || !f.phone) {
            return showNotif("Nama, Email, PIN, dan No WA Wajib Diisi!", "error");
        }
        if (f.pin.length < 6) return showNotif("PIN minimal 6 karakter/angka!", "error");

        setIsSubmittingHr(true);
        const toastId = toast.loading("Memproses data karyawan...");

        try {
            if (f.id) {
                // ==========================================================
                //  LOGIKA EDIT DATA & REAL ganti password (FIXED!)
                // ==========================================================

                // 1. Ambil data auth_id, pin, dan email lama milik karyawan ini
                const { data: empData, error: fetchErr } = await supabase
                    .from('employees')
                    .select('auth_id, pin, email')
                    .eq('id', f.id)
                    .single();

                if (fetchErr) throw fetchErr;

                // 2. Jika PIN dirubah dari PIN lama, panggil fungsi SQL RPC PIN
                if (empData.pin !== f.pin) {
                    const { error: authUpdateError } = await supabase.rpc('update_employee_password', {
                        user_id: empData.auth_id,
                        new_password: f.pin
                    });
                    if (authUpdateError) throw new Error(`Gagal update password di Auth: ${authUpdateError.message}`);
                }

                //  INTEGRASI BARU: Jika EMAIL dirubah, panggil fungsi SQL RPC Email
                if (empData.email !== f.email.trim()) {
                    const { error: authEmailError } = await supabase.rpc('update_employee_email', {
                        user_id: empData.auth_id,
                        new_email: f.email.trim()
                    });
                    if (authEmailError) throw new Error(`Gagal update email di Auth: ${authEmailError.message}`);
                }

                // 3. Update data profile di tabel publik employees
                const { error: updateError } = await supabase.from('employees').update({
                    email: f.email.trim(), // <--- SEKARANG EMAILUDAH MASUK!
                    full_name: f.full_name,
                    pin: f.pin,
                    phone: f.phone,
                    role: f.role,
                    bank_name: f.bank_name || null,
                    account_number: f.account_number || null,
                    bank_name_2: f.bank_name_2 || null,
                    account_number_2: f.account_number_2 || null
                }).eq('id', f.id);

                if (updateError) throw updateError;
                toast.success("Data & PIN Karyawan berhasil diperbarui!", { id: toastId });

            } else {
                // ==========================================================
                // LOGIKA BIKIN KARYAWAN BARU (INSERT)
                // ==========================================================
                const tempSupabase = createTempSupabaseClient();
                const { data: authData, error: authError } = await tempSupabase.auth.signUp({ email: f.email.trim(), password: f.pin });
                if (authError) throw authError;
                if (!authData.user) throw new Error("Gagal membuat user auth.");

                const finalRole = isInitialSetup ? 'admin' : f.role;
                const { error: dbError } = await supabase.from('employees').insert([{
                    auth_id: authData.user.id, email: f.email.trim(), full_name: f.full_name, pin: f.pin, phone: f.phone, role: finalRole,
                    bank_name: f.bank_name || null, account_number: f.account_number || null, bank_name_2: f.bank_name_2 || null, account_number_2: f.account_number_2 || null
                }]);
                if (dbError) throw dbError;
                toast.success(isInitialSetup ? "Bos Admin dibuat! Silakan Login." : "Karyawan baru berhasil didaftarkan!", { id: toastId });
            }

            if (isInitialSetup) {
                setNeedsInitialSetup(false);
                setIsSetupMode(false);
            } else {
                setIsHrModalOpen(false);
            }

            setHrForm({ id: null, role: 'courier', full_name: '', email: '', phone: '', pin: '', bank_name: '', account_number: '', bank_name_2: '', account_number_2: '' });
        } catch (err) {
            console.error(err);
            toast.error(`Gagal menyimpan: ${err.message}`, { id: toastId });
        } finally {
            setIsSubmittingHr(false);
        }
    };

    const fetchAllHistoricalOrders = async () => {
        setLoading(true);
        try {
            const { data: ordersData } = await supabase.from("orders").select("id, status, total_price, customer_name, customer_address, created_at, delivery_fee, is_deleted, customer_wa, raw_order_text, assigned_courier_id, bill_details, kendala_info, image_url, tipe_layanan, bill_sent, completed_at, dispatched_at, failed_couriers, inputted_by").eq("is_deleted", false).order("created_at", { ascending: false }).limit(3000);
            if (ordersData) setAllOrders(ordersData);
            toast.success("Berhasil memuat seluruh riwayat pesanan");
        } catch (error) {
            console.error("Error fetching historical orders:", error);
            toast.error("Gagal memuat riwayat pesanan");
        } finally {
            setLoading(false);
        }
    };

    const fetchActiveOrders = useCallback(async () => {
        const { data, error } = await supabase.from("orders")
            .select("id, status, total_price, customer_name, customer_address, created_at, delivery_fee, is_deleted, customer_wa, raw_order_text, assigned_courier_id, bill_details, kendala_info, image_url, tipe_layanan, bill_sent, completed_at, dispatched_at, failed_couriers, inputted_by, is_group_order, group_bill_ready, group_bill_sent_at")
            .in("status", ["pending", "processing", "hold", "waiting_customer", "delivering"])
            .eq("is_deleted", false).order("created_at", { ascending: false }).limit(500);
        if (error) throw error;
        setAllOrders(data || []);
    }, []);

    const loadGroupAssignments = useCallback(async (orderId) => {
        setGroupAssignmentLoading(prev => ({ ...prev, [orderId]: true }));
        try {
            const { data, error } = await supabase.rpc('admin_get_group_order', { p_order_id: orderId });
            if (error) throw error;
            setGroupAssignments(prev => ({ ...prev, [orderId]: data || [] }));
        } catch (error) {
            console.error('Gagal memuat assignment group:', error);
            showNotif('Gagal memuat detail group order', 'error');
        } finally {
            setGroupAssignmentLoading(prev => ({ ...prev, [orderId]: false }));
        }
    }, []);

    const loadCourierGroupAssignments = useCallback(async () => {
        if (!user?.id || user.role !== 'courier') return;
        setCourierGroupAssignmentsLoading(true);
        try {
            const { data, error } = await supabase.rpc('courier_get_my_group_assignments');
            if (error) throw error;
            setCourierGroupAssignments(data || []);
        } catch (error) {
            console.error('Gagal memuat assignment group kurir:', error);
            showNotif(`Gagal memuat tugas group order: ${error.message || 'unknown error'}`, 'error');
        } finally {
            setCourierGroupAssignmentsLoading(false);
        }
    }, [user?.id, user?.role]);

    const updateCourierGroupAssignmentFee = async (assignmentId, deliveryFee) => {
        const parsedFee = Number(deliveryFee);
        if (!Number.isFinite(parsedFee) || parsedFee < 0) {
            showNotif('Nominal ongkir tidak valid.', 'error');
            return false;
        }
        setUpdatingGroupFeeId(assignmentId);
        try {
            const { error } = await supabase.rpc('courier_update_assignment_fee', {
                p_assignment_id: assignmentId,
                p_delivery_fee: parsedFee
            });
            if (error) throw error;
            showNotif('Ongkir assignment berhasil diperbarui.', 'success');
            await loadCourierGroupAssignments();
            return true;
        } catch (error) {
            showNotif(`Gagal memperbarui ongkir: ${error.message}`, 'error');
            return false;
        } finally {
            setUpdatingGroupFeeId(null);
        }
    };

    const submitCourierGroupBill = async (assignmentId, billSubtotal, billDetails) => {
        const parsedSubtotal = Number(billSubtotal);
        if (!Number.isFinite(parsedSubtotal) || parsedSubtotal < 0) {
            showNotif('Subtotal tagihan tidak valid.', 'error');
            return false;
        }
        setSubmittingGroupBillId(assignmentId);
        try {
            const assignment = courierGroupAssignments.find(item => item.assignment_id === assignmentId);
            const assignmentKey = assignmentId;
            const entrustedItems = assignment && (assignment.tipe_layanan === 'Antar Jemput' || assignment.tipe_layanan === 'Kirim Barang')
                ? parseTitipanObjects(assignment.raw_order_text).map((item, idx) => ({
                    name: item.name,
                    price: Number(jastipPrices[`${assignmentKey}_titipan_${idx}`] ?? item.defaultPrice ?? 0),
                    checked: Boolean(jastipChecked[`${assignmentKey}_titipan_${idx}`])
                }))
                : [];
            const { error } = await supabase.rpc('courier_submit_assignment_bill', {
                p_assignment_id: assignmentId,
                p_bill_subtotal: parsedSubtotal,
                p_bill_details: String(billDetails || '').trim() || null,
                p_entrusted_items: entrustedItems
            });
            if (error) throw error;
            showNotif('Bill group berhasil dikirim ke admin.', 'success');
            await Promise.all([loadCourierGroupAssignments(), fetchActiveOrders()]);
            return true;
        } catch (error) {
            showNotif(`Gagal mengirim bill group: ${error.message}`, 'error');
            return false;
        } finally {
            setSubmittingGroupBillId(null);
        }
    };

    const removeGroupAssignment = async (orderId, assignmentId, reason) => {
        try {
            const { error } = await supabase.rpc('admin_remove_group_assignment', { p_assignment_id: assignmentId, p_reason: reason });
            if (error) throw error;
            showNotif('Assignment kurir berhasil dihapus.', 'success');
            await loadGroupAssignments(orderId);
        } catch (error) {
            showNotif(`Gagal menghapus assignment: ${error.message}`, 'error');
        }
    };

    const fetchEmployees = useCallback(async () => {
        const [couriersResult, employeesResult] = await Promise.all([
            supabase.from("employees").select("id, full_name, pin, role, warning_points, bank_name, account_number, bank_name_2, account_number_2, is_super_admin, is_online").eq("role", "courier").limit(500),
            supabase.from("employees").select("id, full_name, role, email, phone, pin, bank_name, account_number, bank_name_2, account_number_2, warning_points, is_online, auth_id").order("role", { ascending: true }).limit(500)
        ]);
        if (couriersResult.error) throw couriersResult.error;
        if (employeesResult.error) throw employeesResult.error;
        setCouriersList(couriersResult.data || []);
        setAllEmployees(employeesResult.data || []);
    }, []);

    const fetchCustomers = useCallback(async (searchTerm = '') => {
        const rawSearch = String(searchTerm || '').trim();
        const safeSearch = rawSearch.replace(/[%_,()]/g, ' ').replace(/\s+/g, ' ').trim();
        let query = supabase
            .from("customers")
            .select("id, name, phone, address, auth_id, created_at")
            .order("created_at", { ascending: false })
            .limit(20);

        if (safeSearch.length >= 2) {
            const digits = safeSearch.replace(/\D/g, '');
            const candidates = new Set([safeSearch]);
            if (digits) {
                candidates.add(digits);
                if (digits.startsWith('0')) candidates.add(`62${digits.slice(1)}`);
                if (digits.startsWith('62')) candidates.add(`0${digits.slice(2)}`);
            }
            const filters = [`name.ilike.%${safeSearch}%`];
            candidates.forEach((candidate) => {
                if (candidate.length >= 2) filters.push(`phone.ilike.%${candidate}%`);
            });
            query = query.or(filters.join(','));
        }

        const { data, error } = await query;
        if (error) throw error;
        setCustomersList(data || []);
    }, []);

    const refreshManualOrderData = useCallback(async (searchTerm = '') => {
        const { data, error } = await supabase
            .from("employees")
            .select("id, full_name, pin, role, warning_points, bank_name, account_number, bank_name_2, account_number_2, is_super_admin, is_online")
            .eq("role", "courier")
            .limit(500);
        if (error) throw error;
        setCouriersList(data || []);
        await fetchCustomers(searchTerm);
    }, [fetchCustomers]);

    const normalizeCustomerPhone = (value) => {
        const digits = String(value || '').replace(/\D/g, '');
        if (digits.startsWith('62')) return digits;
        if (digits.startsWith('0')) return `62${digits.slice(1)}`;
        return digits;
    };

    const openEditCustomer = () => {
        const customer = customersList.find((item) => item.id === manualForm.customerId);
        if (customer) {
            setCustomerEditKey((previous) => previous + 1);
            setEditingCustomer(customer);
        }
    };

    const submitEditCustomer = async (form) => {
        const name = form.name.trim();
        const phone = normalizeCustomerPhone(form.phone);
        if (!name || phone.length < 8) {
            showNotif('Nama dan nomor WhatsApp yang valid wajib diisi', 'error');
            return;
        }
        setIsSavingCustomer(true);
        try {
            const { data, error } = await supabase.rpc('admin_update_manual_customer', {
                p_customer_id: editingCustomer.id,
                p_name: name,
                p_phone: phone,
                p_address: form.address.trim() || null,
            });
            if (error) throw error;
            const updated = data || { ...editingCustomer, name, phone, address: form.address.trim() || null };
            setCustomersList((prev) => prev.map((customer) => customer.id === editingCustomer.id ? { ...customer, ...updated } : customer));
            setManualForm((prev) => ({ ...prev, customerId: editingCustomer.id, name: updated.name, wa: updated.phone, address: updated.address || '' }));
            setEditingCustomer(null);
            showNotif('Data customer berhasil diperbarui', 'success');
        } catch (error) {
            console.error('Gagal update customer:', error);
            showNotif(error.message || 'Gagal memperbarui data customer', 'error');
        } finally {
            setIsSavingCustomer(false);
        }
    };

    const fetchCourierProfile = useCallback(async (courierId) => {
        const { data, error } = await supabase.from('employees')
            .select('id, auth_id, full_name, email, phone, pin, role, bank_name, account_number, bank_name_2, account_number_2, warning_points, is_online, is_super_admin')
            .eq('id', courierId).maybeSingle();
        if (error) throw error;
        setCourierProfile(data);
    }, []);

    const fetchRatingsAndSettings = useCallback(async () => {
        const [ratingsResult, settingsResult] = await Promise.all([
            supabase.from("ratings").select("id, order_id, target_id, target_type, rating, review").eq("target_type", "courier").order("created_at", { ascending: false }).limit(100),
            supabase.from("app_settings").select("id, profit_share, kas_share").eq("id", 1).maybeSingle()
        ]);
        if (ratingsResult.error) throw ratingsResult.error;
        if (settingsResult.error) throw settingsResult.error;

        const rawRatings = ratingsResult.data || [];
        const orderIds = [...new Set(rawRatings.map(rating => rating.order_id).filter(orderId => orderId != null))];
        const { data: existingOrders, error: ordersError } = orderIds.length
            ? await supabase.from("orders").select("id, is_deleted").in("id", orderIds).limit(100)
            : { data: [], error: null };
        if (ordersError) throw ordersError;

        const validOrderIds = new Set((existingOrders || []).filter(order => order.is_deleted !== true).map(order => order.id));
        const stats = {};
        const orderRatingsById = {};
        rawRatings.filter(rating => validOrderIds.has(rating.order_id)).forEach(rating => {
            if (rating.order_id) orderRatingsById[rating.order_id] = rating;
            if (rating.target_id) {
                if (!stats[rating.target_id]) stats[rating.target_id] = { sum: 0, count: 0 };
                stats[rating.target_id].sum += rating.rating;
                stats[rating.target_id].count += 1;
            }
        });
        setCourierRatingStats(Object.fromEntries(Object.entries(stats).map(([id, value]) => [id, { average: (value.sum / value.count).toFixed(1), count: value.count }])));
        setOrderRatings(orderRatingsById);
        if (settingsResult.data) {
            setAdminProfitShare(settingsResult.data.profit_share ?? 10);
            setKasShare(settingsResult.data.kas_share ?? 10);
        }
    }, []);


    // ==========================================
    // LAZY LOAD HISTORY LOGIC
    // ==========================================
    const getPeriodDateRange = (period, customStart, customEnd) => {
        const now = new Date();
        if (period === 'today') {
            const start = new Date(now.setHours(0, 0, 0, 0)).toISOString();
            const end = new Date(now.setHours(23, 59, 59, 999)).toISOString();
            return { start, end };
        }
        if (period === 'week') {
            const start = new Date(now);
            start.setDate(start.getDate() - 7);
            start.setHours(0, 0, 0, 0);
            return { start: start.toISOString(), end: null };
        }
        if (period === 'month') {
            const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString();
            const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).toISOString();
            return { start, end };
        }
        if (period === 'year') {
            const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0).toISOString();
            const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999).toISOString();
            return { start, end };
        }
        if (period === 'custom' && customStart && customEnd) {
            const start = new Date(customStart);
            start.setHours(0, 0, 0, 0);
            const end = new Date(customEnd);
            end.setHours(23, 59, 59, 999);
            return { start: start.toISOString(), end: end.toISOString() };
        }
        if (period === 'all') {
            return { start: null, end: null };
        }
        return { start: null, end: null };
    };

    const fetchAnalyticsData = useCallback(async (role, period, customStart, customEnd) => {
        if (period === 'custom' && (!customStart || !customEnd)) return;
        try {
            const { start, end } = getPeriodDateRange(period, customStart, customEnd);

            let allData = [];
            let from = 0;
            const pageSize = 1000;

            while (true) {
                let pagedQuery = supabase.from("orders")
                    .select("id, status, total_price, delivery_fee, tipe_layanan, created_at, completed_at, dispatched_at, assigned_courier_id, failed_couriers")
                    .in("status", ["completed", "cancelled"])
                    .eq("is_deleted", false)
                    .order("created_at", { ascending: false })
                    .range(from, from + pageSize - 1);

                if (start) pagedQuery = pagedQuery.gte("created_at", start);
                if (end) pagedQuery = pagedQuery.lte("created_at", end);

                const { data, error } = await pagedQuery;
                if (error) throw error;

                allData = [...allData, ...(data || [])];

                if (!data || data.length < pageSize) {
                    break;
                }
                from += pageSize;
            }

            if (role === 'admin') {
                setAdminAnalyticsOrders(allData);
            } else {
                setCourierAnalyticsOrders(allData);
            }
        } catch (err) {
            console.error("Error lazy loading analytics:", err);
            toast.error("Gagal menarik data analitik.");
        }
    }, []);

    const fetchHistoricalData = useCallback(async (role, period, customStart, customEnd, historyFilters = {}) => {
        if (period === 'custom' && (!customStart || !customEnd)) return;
        setIsFetchingHistory(true);
        try {
            const { start, end } = getPeriodDateRange(period, customStart, customEnd);
            let query = supabase.from("orders").select("id, status, total_price, customer_name, customer_address, created_at, delivery_fee, is_deleted, customer_wa, raw_order_text, assigned_courier_id, bill_details, kendala_info, image_url, tipe_layanan, bill_sent, completed_at, dispatched_at, failed_couriers, inputted_by").in("status", ["completed", "cancelled"]).eq("is_deleted", false).order("created_at", { ascending: false });

            if (start) query = query.gte("created_at", start);
            if (end) query = query.lte("created_at", end);

            // Fetch specific courier orders directly in database for precise pagination
            if (role === 'courier' && user?.id) {
                query = query.or(`assigned_courier_id.eq.${user.id},failed_couriers.cs.[{"id":"${user.id}"}]`);
            }

            if (role === 'admin') {
                const { search, service, status, courierId, limit } = historyFilters;

                query = query.in('status', ['completed', 'cancelled']);
                if (service && service !== 'all') query = query.eq('tipe_layanan', service);
                if (courierId && courierId !== 'all') query = query.eq('assigned_courier_id', courierId);
                if (status === 'completed') query = query.eq('status', 'completed');
                if (status === 'cancelled') query = query.eq('status', 'cancelled').eq('failed_couriers', '[]');
                if (status === 'failed') query = query.eq('status', 'cancelled').neq('failed_couriers', '[]');
                if (search) {
                    const escapedSearch = escapePostgrestIlikeValue(search);
                    query = query.or(`customer_name.ilike.%${escapedSearch}%,customer_wa.ilike.%${escapedSearch}%`);
                }
                query = query.limit(limit);
            } else {
                const { search, service, limit } = historyFilters;
                if (service && service !== 'all') query = query.eq('tipe_layanan', service);
                if (search) {
                    const escapedSearch = escapePostgrestIlikeValue(search);
                    query = query.or(`customer_name.ilike.%${escapedSearch}%,customer_wa.ilike.%${escapedSearch}%`);
                }
                query = query.limit(limit);
            }

            const { data, error } = await query;
            if (error) throw error;

            if (role === 'admin') {
                setAdminHistoricalOrders(data || []);
            } else {
                const { data: groupHistory, error: groupHistoryError } = await supabase.rpc('courier_get_my_group_history', {
                    p_search: historyFilters.search || null,
                    p_start: start,
                    p_end: end,
                    p_limit: historyFilters.limit
                });
                if (groupHistoryError && !/function .* does not exist/i.test(groupHistoryError.message || '')) throw groupHistoryError;
                const normalizedGroupHistory = (groupHistory || []).filter(item => !historyFilters.service || historyFilters.service === 'all' || item.tipe_layanan === historyFilters.service).map(item => ({
                    id: item.order_id,
                    assignment_id: item.assignment_id,
                    status: item.order_status,
                    assignment_status: item.assignment_status,
                    total_price: item.bill_subtotal,
                    delivery_fee: item.delivery_fee,
                    customer_name: item.customer_name,
                    customer_wa: item.customer_wa,
                    customer_address: item.customer_address,
                    raw_order_text: item.raw_order_text,
                    tipe_layanan: item.tipe_layanan,
                    bill_details: item.bill_details,
                    entrusted_items: item.entrusted_items,
                    assigned_courier_id: user.id,
                    created_at: item.action_time,
                    completed_at: item.action_time,
                    failed_couriers: [],
                    is_group_order: true
                }));
                setCourierHistoricalOrders([...(data || []), ...normalizedGroupHistory]);
            }
        } catch (err) {
            console.error("Error lazy loading history:", err);
            toast.error("Gagal menarik data riwayat.");
        } finally {
            setIsFetchingHistory(false);
        }
    }, [user?.id]);

    // Admin Lazy Load - Riwayat
    useEffect(() => {
        if (!user || (user.role !== 'admin' && user.role !== 'superadmin')) return;
        if (adminMainTab === 'riwayat') {
            const timer = window.setTimeout(() => {
                void fetchHistoricalData('admin', adminFilterPeriod, adminFilterStartDate, adminFilterEndDate, {
                    search: debouncedAdminHistorySearch,
                    service: adminFilterService,
                    status: adminFilterStatus,
                    courierId: adminFilterCourier,
                    limit: adminHistoryLimit
                });
            }, 0);
            return () => window.clearTimeout(timer);
        }
    }, [adminMainTab, adminFilterPeriod, adminFilterStartDate, adminFilterEndDate, adminFilterService, adminFilterStatus, adminFilterCourier, debouncedAdminHistorySearch, adminHistoryLimit, user, fetchHistoricalData]);

    // Admin Lazy Load - Analitik
    useEffect(() => {
        if (!user || (user.role !== 'admin' && user.role !== 'superadmin')) return;
        if (adminMainTab === 'laporan') {
            const timer = window.setTimeout(() => { void fetchAnalyticsData('admin', adminFilterPeriod, adminFilterStartDate, adminFilterEndDate); }, 0);
            return () => window.clearTimeout(timer);
        }
    }, [adminMainTab, adminFilterPeriod, adminFilterStartDate, adminFilterEndDate, user, fetchAnalyticsData]);

    // Courier Lazy Load - Riwayat
    useEffect(() => {
        if (!user || user.role !== 'courier') return;
        if (courierMainTab === 'riwayat') {
            const timer = window.setTimeout(() => {
                void fetchHistoricalData('courier', courierFilterPeriod, courierFilterStartDate, courierFilterEndDate, {
                    search: debouncedCourierHistorySearch,
                    service: courierFilterService,
                    limit: courierHistoryLimit
                });
            }, 0);
            return () => window.clearTimeout(timer);
        }
    }, [courierMainTab, courierFilterPeriod, courierFilterStartDate, courierFilterEndDate, courierFilterService, debouncedCourierHistorySearch, courierHistoryLimit, user, fetchHistoricalData]);

    // Courier Lazy Load - Analitik
    useEffect(() => {
        if (!user || user.role !== 'courier') return;
        if (courierMainTab === 'analitik') {
            const timer = window.setTimeout(() => { void fetchAnalyticsData('courier', courierFilterPeriod, courierFilterStartDate, courierFilterEndDate); }, 0);
            return () => window.clearTimeout(timer);
        }
    }, [courierMainTab, courierFilterPeriod, courierFilterStartDate, courierFilterEndDate, user, fetchAnalyticsData]);

    // Fallback mobile/PWA: refresh assignment group hanya saat tab Tugas aktif.
    // Realtime tetap menjadi jalur utama; interval ini membantu saat socket Android sleep.
    useEffect(() => {
        if (!user || user.role !== 'courier' || courierMainTab !== 'tugas') return undefined;

        const refreshIfVisible = () => {
            if (document.visibilityState === 'visible') {
                void loadCourierGroupAssignments();
            }
        };

        refreshIfVisible();
        const intervalId = window.setInterval(refreshIfVisible, 60000);
        document.addEventListener('visibilitychange', refreshIfVisible);

        return () => {
            window.clearInterval(intervalId);
            document.removeEventListener('visibilitychange', refreshIfVisible);
        };
    }, [courierMainTab, user, loadCourierGroupAssignments]);
    // ==========================================

    const updateGlobalSettings = async (field, newVal) => {
        const val = Math.max(0, parseInt(newVal, 10) || 0);
        if (field === 'admin') setAdminProfitShare(val); else setKasShare(val);
        try {
            await supabase.from("app_settings").update({ [field === 'admin' ? 'profit_share' : 'kas_share']: val }).eq("id", 1);
            showNotif("Pengaturan terupdate Real-time!", "success");
        } catch (err) { console.error(err); }
    };

    // [handleEditCourierProfile dipindahkan ke src/pages/courier/CourierProfilTab.jsx]

    useEffect(() => {
        if (!user) return;
        const initialFetchTimer = window.setTimeout(() => {
            setLoading(true);
            const initialRequests = [fetchActiveOrders(), fetchEmployees(), fetchRatingsAndSettings()];
            if (user.role === 'admin' || user.role === 'superadmin') initialRequests.push(fetchCustomers());
            if (user.role === 'courier') {
                initialRequests.push(fetchCourierProfile(user.id));
                initialRequests.push(loadCourierGroupAssignments());
            }
            void Promise.all(initialRequests).catch(error => console.error('Gagal memuat data aplikasi:', error)).finally(() => setLoading(false));
            requestNotificationPermission();
            if (user.role === 'admin' || user.role === 'superadmin') void fetchReportsData();
            if (user.role === 'courier') void fetchCourierReportsData(user, setCourierReports);
        }, 0);

        const channel = supabase.channel('realtime_all_tables')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (p) => {
                setAllOrders(prev => [p.new, ...prev]);
                // 1. ADMIN cuma dapet alarm kalau orderannya masuk dari Bot WA (status pending)
                if (user.role === 'admin' && p.new.status === 'pending') {
                    playAlertSound();
                    showPushNotification(" Order Baru Masuk!", `Ada orderan dari: ${p.new.customer_name || p.new.customer_wa.split('-')[0]}`);
                }
                // 2. KURIR dapet alarm kalau Admin input order manual & langsung di-dispatch ke kurir tsb
                if (user.role === 'courier' && p.new.assigned_courier_id === user.id && p.new.status === 'processing') {
                    playAlertSound();
                    showPushNotification(" Tugas Baru Masuk!", "Admin memberi tugas baru. Cek aplikasi sekarang!");
                }
                if (user.role === 'courier' && p.new.is_group_order) {
                    window.setTimeout(() => { void loadCourierGroupAssignments(); }, 300);
                }
            })
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' }, (p) => {
                if (p.new.is_deleted === true) {
                    setAllOrders(prev => prev.filter(o => o.id !== p.new.id));
                    setAdminHistoricalOrders(prev => prev.filter(o => o.id !== p.new.id));
                    setCourierHistoricalOrders(prev => prev.filter(o => o.id !== p.new.id));
                    return;
                }
                setAllOrders(prev => prev.map(o => o.id === p.new.id ? p.new : o));
                if (user.role === 'courier' && p.old?.delivery_fee !== p.new?.delivery_fee) {
                    setDispatchInputs(prev => {
                        const next = { ...prev };
                        delete next[`${p.new.id}_updateFee`];
                        return next;
                    });
                }
                const oldStatus = p.old?.status;
                const newStatus = p.new?.status;

                // --- REALTIME UPDATE UNTUK RIWAYAT / ANALITIK ---
                if (['completed', 'cancelled'].includes(newStatus)) {
                    const updateHist = (prev) => {
                        if (!prev.find(o => o.id === p.new.id)) return [p.new, ...prev].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
                        return prev.map(o => o.id === p.new.id ? p.new : o);
                    };
                    if (user.role === 'admin' || user.role === 'superadmin') setAdminHistoricalOrders(updateHist);
                    else if (user.role === 'courier') setCourierHistoricalOrders(updateHist);
                }


                // --- ALARM UNTUK KURIR ---
                if (user.role === 'courier' && p.new.assigned_courier_id === user.id) {
                    // Admin nge-dispatch tugas (dari pending/waiting ke processing)
                    if (newStatus === 'processing' && oldStatus !== 'processing') {
                        playAlertSound();
                        showPushNotification(" Tugas Baru Diterima!", "Cek layar Tugas Aktif sekarang!");
                    }
                    // Admin ngebatalin orderan yang lagi dipegang kurir
                    if (newStatus === 'cancelled' && oldStatus !== 'cancelled') {
                        playAlertSound();
                        showPushNotification(" Order Dibatalkan", "Admin telah membatalkan orderan ini.");
                    }
                }
                if (user.role === 'courier' && p.new.is_group_order) {
                    void loadCourierGroupAssignments();
                }

                // --- ALARM UNTUK ADMIN (Balasan dari Lapangan) ---
                if (user.role === 'admin' && newStatus !== oldStatus) {
                    if (newStatus === 'hold') {
                        playAlertSound();
                        showPushNotification(" Kurir Lapor Kendala!", `Cek Order #${p.new.id}, kurir sedang negosiasi di lapangan.`);
                    } else if (newStatus === 'waiting_customer') {
                        playAlertSound();
                        showPushNotification(" Kurir Nyerah!", `Kurir membatalkan Order #${p.new.id}. Segera hubungi customer!`);
                    } else if (newStatus === 'delivering' && p.new.tipe_layanan === 'Belanja') {
                        playAlertSound();
                        showPushNotification(" Tagihan Jastip Siap", `Order #${p.new.id} siap dikirim struknya ke customer.`);
                    }
                }
            })
            .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'orders' }, (p) => {
                setAllOrders(prev => prev.filter(o => o.id !== p.old.id));
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments' }, (p) => {
                if (user.role === 'courier') {
                    void loadCourierGroupAssignments();
                }
                if (user.role === 'admin' || user.role === 'superadmin') {
                    const orderId = p.new?.order_id || p.old?.order_id;
                    if (orderId) void loadGroupAssignments(orderId);
                }
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'employees' }, (p) => {
                if (p.eventType === 'INSERT') {
                    setAllEmployees(prev => [p.new, ...prev]);
                    if (p.new.role === 'courier') setCouriersList(prev => [p.new, ...prev]);
                } else if (p.eventType === 'UPDATE') {
                    setAllEmployees(prev => prev.map(e => e.id === p.new.id ? p.new : e));
                    if (p.new.role === 'courier') setCouriersList(prev => prev.map(e => e.id === p.new.id ? p.new : e));
                } else if (p.eventType === 'DELETE') {
                    setAllEmployees(prev => prev.filter(e => e.id !== p.old.id));
                    setCouriersList(prev => prev.filter(e => e.id !== p.old.id));
                }
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, (p) => {
                if (p.eventType === 'INSERT') {
                    setCustomersList(prev => [p.new, ...prev]);
                } else if (p.eventType === 'UPDATE') {
                    setCustomersList(prev => prev.map(c => c.id === p.new.id ? p.new : c));
                } else if (p.eventType === 'DELETE') {
                    setCustomersList(prev => prev.filter(c => c.id !== p.old.id));
                }
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (p) => {
                if (p.new) {
                    if (p.new.profit_share !== undefined) setAdminProfitShare(p.new.profit_share);
                    if (p.new.kas_share !== undefined) setKasShare(p.new.kas_share);
                }
            })
            .subscribe();

        return () => { window.clearTimeout(initialFetchTimer); supabase.removeChannel(channel); };
    }, [user, fetchActiveOrders, fetchEmployees, fetchCustomers, fetchCourierProfile, fetchRatingsAndSettings, fetchReportsData, fetchCourierReportsData, loadCourierGroupAssignments, loadGroupAssignments, requestNotificationPermission]);

    const employeeNameByAuthId = new Map(
        allEmployees
            .filter(employee => employee.auth_id && employee.full_name)
            .map(employee => [employee.auth_id, employee.full_name])
    );
    const withInputterName = (order) => ({
        ...order,
        inputted_by_name: employeeNameByAuthId.get(order.inputted_by) || order.inputted_by || null
    });
    const displayOrders = allOrders.map(withInputterName);
    const adminPendingOrders = displayOrders.filter(o => o.status === 'pending');
    const adminProcessingOrders = displayOrders.filter(o => o.status === 'processing' || o.status === 'hold' || o.status === 'waiting_customer' || o.status === 'delivering');
    const courierGroupOrders = courierGroupAssignments.map(assignment => ({
        id: assignment.order_id,
        assignment_id: assignment.assignment_id,
        assigned_courier_id: assignment.courier_id,
        delivery_fee: assignment.delivery_fee,
        assignment_status: assignment.assignment_status,
        bill_subtotal: assignment.bill_subtotal,
        bill_details: assignment.bill_details,
        bill_submitted_at: assignment.bill_submitted_at,
        is_group_order: assignment.is_group_order,
        group_bill_ready: assignment.group_bill_ready,
        status: assignment.order_status,
        customer_name: assignment.customer_name,
        customer_wa: assignment.customer_wa,
        customer_address: assignment.customer_address,
        raw_order_text: assignment.raw_order_text,
        tipe_layanan: assignment.tipe_layanan,
        image_url: assignment.image_url,
        created_at: assignment.order_created_at,
        failed_couriers: assignment.failed_couriers,
        inputted_by: assignment.inputted_by,
        inputted_by_name: assignment.inputted_by_name || assignment.inputted_by || null
    }));
    const courierActiveOrders = [
        ...allOrders
            .filter(o => (o.status === 'processing' || o.status === 'hold' || o.status === 'delivering') && o.assigned_courier_id === user?.id)
            .map(withInputterName),
        ...courierGroupOrders
    ].filter((order, index, orders) => orders.findIndex(candidate =>
        candidate.id === order.id && candidate.assignment_id === order.assignment_id
    ) === index);
    const courierHistoryOrders = courierHistoricalOrders.filter(o => {
        return ((o.status === 'completed' || o.status === 'cancelled') && o.assigned_courier_id === user?.id) || (o.failed_couriers && Array.isArray(o.failed_couriers) && o.failed_couriers.some(fc => fc.id === user?.id));
    });

    const adminAnalytics = useMemo(() => {
        try {
            const periodOrders = adminAnalyticsOrders.filter(o => isWithinPeriod(o.created_at, adminFilterPeriod, adminFilterStartDate, adminFilterEndDate));
            const analitikSelesai = periodOrders.filter(o => o.status === 'completed');

            const totalOngkirPeriode = analitikSelesai.reduce((sum, o) => sum + (parseFloat(o.delivery_fee) || 0), 0);
            const hakAdminPure = totalOngkirPeriode * (adminProfitShare / 100);

            const totalOrdersPeriod = periodOrders.length;
            const suksesOrders = periodOrders.filter(o => o.status === 'completed').length;
            const batalOrders = periodOrders.filter(o => o.status === 'cancelled' && (!o.failed_couriers || o.failed_couriers.length === 0)).length;
            const gagalOrders = periodOrders.filter(o => o.failed_couriers && o.failed_couriers.length > 0).length;

            const persenSukses = totalOrdersPeriod > 0 ? ((suksesOrders / totalOrdersPeriod) * 100).toFixed(1) : 0;
            const persenBatal = totalOrdersPeriod > 0 ? ((batalOrders / totalOrdersPeriod) * 100).toFixed(1) : 0;
            const persenGagal = totalOrdersPeriod > 0 ? ((gagalOrders / totalOrdersPeriod) * 100).toFixed(1) : 0;

            let totalMins = 0, countAll = 0, belanjaMins = 0, countBelanja = 0, ojekMins = 0, countOjek = 0, kirimMins = 0, countKirim = 0;
            analitikSelesai.forEach(o => {
                const m = getDurationMins(o.dispatched_at, o.completed_at);
                if (m !== null) {
                    totalMins += m; countAll++;
                    if (o.tipe_layanan === 'Belanja') { belanjaMins += m; countBelanja++; }
                    else if (o.tipe_layanan === 'Antar Jemput') { ojekMins += m; countOjek++; }
                    else if (o.tipe_layanan === 'Kirim Barang') { kirimMins += m; countKirim++; }
                }
            });
            const avgDurationAll = countAll > 0 ? formatDurLabel(totalMins / countAll) : '-';
            const avgDurationBelanja = countBelanja > 0 ? formatDurLabel(belanjaMins / countBelanja) : '-';
            const avgDurationOjek = countOjek > 0 ? formatDurLabel(ojekMins / countOjek) : '-';
            const avgDurationKirim = countKirim > 0 ? formatDurLabel(kirimMins / countKirim) : '-';

            const timeMap = {}; const hourMap = Array.from({ length: 24 }, (_, i) => ({ name: `${i.toString().padStart(2, '0')}:00`, Belanja: 0, 'Antar Jemput': 0, 'Kirim Barang': 0 }));
            [...periodOrders].reverse().forEach(o => {
                const d = new Date(o.created_at);
                let key = '';
                if (adminChartGrouping === 'daily') key = d.toLocaleDateString('id-ID', { month: 'short', day: 'numeric' });
                else if (adminChartGrouping === 'weekly') { const firstDay = new Date(d.setDate(d.getDate() - d.getDay() + 1)); key = `Mg ${Math.ceil(firstDay.getDate() / 7)} ${firstDay.toLocaleDateString('id-ID', { month: 'short' })}`; }
                else if (adminChartGrouping === 'monthly') key = d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
                else if (adminChartGrouping === 'yearly') key = d.getFullYear().toString();

                if (!timeMap[key]) timeMap[key] = { name: key, Belanja: 0, 'Antar Jemput': 0, 'Kirim Barang': 0 };
                const s = o.tipe_layanan || 'Belanja';
                if (timeMap[key][s] !== undefined) timeMap[key][s]++;
                if (hourMap[d.getHours()][s] !== undefined) hourMap[d.getHours()][s]++;
            });

            let targetOrders = 0;
            if (adminFilterPeriod === 'week') targetOrders = 20;
            else if (adminFilterPeriod === 'month') targetOrders = 80;
            else if (adminFilterPeriod === 'year') targetOrders = 1040;

            let totalSumbanganKasGlobal = 0;
            let totalUangKasGlobal = 0;
            let totalDendaGlobal = 0;
            let totalHakKurirGlobal = 0;

            const totalSelesaiPeriod = analitikSelesai.length;

            const courierPerformance = couriersList.map(c => {
                const cOrdersAll = periodOrders.filter(o => o.assigned_courier_id === c.id);
                const cTotalAssigned = cOrdersAll.length;
                const cOrdersSelesai = analitikSelesai.filter(o => o.assigned_courier_id === c.id);
                const cTotalSelesai = cOrdersSelesai.length;
                const cTotalBatal = cOrdersAll.filter(o => o.status === 'cancelled' && (!o.failed_couriers || o.failed_couriers.length === 0)).length;
                const cTotalGagal = cOrdersAll.filter(o => o.failed_couriers && Array.isArray(o.failed_couriers) && o.failed_couriers.some(fc => fc.id === c.id)).length;

                const cOngkir = cOrdersSelesai.reduce((sum, o) => sum + (parseFloat(o.delivery_fee) || 0), 0);

                const cDenda = (targetOrders > 0 && cTotalSelesai < targetOrders) ? (targetOrders - cTotalSelesai) * 1000 : 0;
                const cAdminCut = cOngkir * (adminProfitShare / 100);
                const cMingguAktif = new Set(cOrdersSelesai.map(o => {
                    const orderDate = new Date(o.created_at);
                    const dayOffset = (orderDate.getDay() + 6) % 7;
                    orderDate.setDate(orderDate.getDate() - dayOffset);
                    return `${orderDate.getFullYear()}-${String(orderDate.getMonth() + 1).padStart(2, '0')}-${String(orderDate.getDate()).padStart(2, '0')}`;
                })).size;
                const cKasCut = cMingguAktif * (Number(kasShare) || 0);
                const cTotalPotongan = cAdminCut + cKasCut + cDenda;
                const cSetoranKasTotal = cKasCut + cDenda;

                totalSumbanganKasGlobal += cSetoranKasTotal;
                totalUangKasGlobal += cKasCut;
                totalDendaGlobal += cDenda;

                const cHakKurirTemp = cOngkir - cTotalPotongan;
                const cHakKurirFinal = Math.max(0, cHakKurirTemp);
                totalHakKurirGlobal += cHakKurirFinal;

                return {
                    id: c.id, nama: c.full_name, totalSelesai: cTotalSelesai, totalBatal: cTotalBatal, totalGagal: cTotalGagal, totalAssigned: cTotalAssigned,
                    successRate: cTotalAssigned > 0 ? ((cTotalSelesai / cTotalAssigned) * 100).toFixed(1) : 0,
                    cancelRate: cTotalAssigned > 0 ? ((cTotalBatal / cTotalAssigned) * 100).toFixed(1) : 0,
                    failRate: cTotalAssigned > 0 ? ((cTotalGagal / cTotalAssigned) * 100).toFixed(1) : 0,
                    ongkir: cOngkir, potonganAdmin: cAdminCut, uangKas: cKasCut, mingguAktif: cMingguAktif, totalPotongan: cTotalPotongan, setoranKas: cSetoranKasTotal, denda: cDenda, hakKurir: cHakKurirFinal, persentase: totalSelesaiPeriod > 0 ? ((cTotalSelesai / totalSelesaiPeriod) * 100).toFixed(1) : 0
                };
            }).sort((a, b) => b.totalSelesai - a.totalSelesai);

            return {
                periodOrders, analitikSelesai, totalOngkirPeriode, hakAdminPure,
                totalKasTermasukDenda: totalSumbanganKasGlobal, totalUangKasGlobal, totalDendaGlobal, totalHakKurirGlobal,
                serviceData: [{ name: 'Belanja', value: periodOrders.filter(o => o.tipe_layanan === 'Belanja').length, fill: '#004aad' }, { name: 'Antar Jemput', value: periodOrders.filter(o => o.tipe_layanan === 'Antar Jemput').length, fill: '#ffde59' }, { name: 'Kirim Barang', value: periodOrders.filter(o => o.tipe_layanan === 'Kirim Barang').length, fill: '#10b981' }],
                trendDataTime: Object.values(timeMap), trendDataHour: hourMap, courierPerformance,
                totalOrdersPeriod, suksesOrders, batalOrders, gagalOrders, persenSukses, persenBatal, persenGagal,
                avgDurationAll, avgDurationBelanja, avgDurationOjek, avgDurationKirim, targetOrders
            };
        } catch {
            return { periodOrders: [], analitikSelesai: [], totalOngkirPeriode: 0, hakAdminPure: 0, totalKasTermasukDenda: 0, totalUangKasGlobal: 0, totalDendaGlobal: 0, totalHakKurirGlobal: 0, serviceData: [], trendDataTime: [], trendDataHour: [], courierPerformance: [], totalOrdersPeriod: 0, suksesOrders: 0, batalOrders: 0, gagalOrders: 0, persenSukses: 0, persenBatal: 0, persenGagal: 0, avgDurationAll: '-', avgDurationBelanja: '-', avgDurationOjek: '-', avgDurationKirim: '-', targetOrders: 0 };
        }
    }, [adminAnalyticsOrders, adminFilterPeriod, adminFilterStartDate, adminFilterEndDate, adminChartGrouping, adminProfitShare, kasShare, couriersList]);

    const courierAnalytics = useMemo(() => {
        try {
            const periodOrders = courierAnalyticsOrders.filter(o => isWithinPeriod(o.created_at, courierFilterPeriod, courierFilterStartDate, courierFilterEndDate) && (courierFilterService === 'all' || o.tipe_layanan === courierFilterService));

            // =======================================================================
            // LOGIKA BARU: MESIN PEMBELAH RIWAYAT (ACTION-BASED HISTORY)
            // Memecah 1 orderan jadi 2 kartu kalau kurir pernah gagal lalu sukses
            // =======================================================================
            const flattenedHistory = [];

            periodOrders.forEach(o => {
                // 1. Cek apakah kurir ini pernah NYERAH di orderan ini?
                if (o.failed_couriers && Array.isArray(o.failed_couriers)) {
                    o.failed_couriers.filter(fc => fc.id === user?.id).forEach(fc => {
                        flattenedHistory.push({
                            ...o,
                            _viewMode: 'failed',
                            _failedReason: fc.reason,
                            _actionTime: fc.time || o.created_at
                        });
                    });
                }
                // 2. Cek apakah kurir ini yang menyelesaikan (Sukses) / membatalkan (Cancel) di akhir?
                if ((o.status === 'completed' || o.status === 'cancelled') && o.assigned_courier_id === user?.id) {
                    flattenedHistory.push({
                        ...o,
                        _viewMode: 'final',
                        _actionTime: o.completed_at || o.created_at
                    });
                }
            });

            // Urutkan dari kejadian yang paling baru
            flattenedHistory.sort((a, b) => new Date(b._actionTime).getTime() - new Date(a._actionTime).getTime());

            // Hitung statistik dari Riwayat yang udah dibelah
            const successOrders = flattenedHistory.filter(o => o._viewMode === 'final' && o.status === 'completed');
            const totalPendapatan = successOrders.reduce((sum, o) => sum + (parseFloat(o.delivery_fee) || 0), 0);
            const potonganAdmin = totalPendapatan * (Number(adminProfitShare) || 0) / 100;
            // Samakan sumber minggu aktif dengan analitik admin: semua order completed
            // milik kurir pada periode aktif, tanpa bergantung pada flattenedHistory.
            const courierCompletedOrders = periodOrders.filter(o => o.status === 'completed' && o.assigned_courier_id === user?.id);
            const mingguAktif = new Set(courierCompletedOrders.map(o => {
                const orderDate = new Date(o.created_at);
                const dayOffset = (orderDate.getDay() + 6) % 7;
                orderDate.setDate(orderDate.getDate() - dayOffset);
                return `${orderDate.getFullYear()}-${String(orderDate.getMonth() + 1).padStart(2, '0')}-${String(orderDate.getDate()).padStart(2, '0')}`;
            })).size;
            const potonganKas = mingguAktif * (Number(kasShare) || 0);
            const totalPotongan = potonganAdmin + potonganKas;

            let target = 0;
            if (courierFilterPeriod === 'week') target = 20;
            else if (courierFilterPeriod === 'month') target = 80;
            else if (courierFilterPeriod === 'year') target = 1040;

            const countSukses = successOrders.length;
            const countBatal = flattenedHistory.filter(o => o._viewMode === 'final' && o.status === 'cancelled').length;
            const countGagal = flattenedHistory.filter(o => o._viewMode === 'failed').length;
            const totalAction = countSukses + countBatal + countGagal;

            const denda = (target > 0 && countSukses < target) ? (target - countSukses) * 1000 : 0;
            const bersihPendapatan = Math.max(0, totalPendapatan - totalPotongan - denda);
            const totalTalanganKeluar = successOrders.reduce((sum, o) => sum + (parseFloat(o.total_price) || 0), 0);

            const belanjaSks = successOrders.filter(o => o.tipe_layanan === 'Belanja').length;
            const ojekSks = successOrders.filter(o => o.tipe_layanan === 'Antar Jemput').length;
            const kirimSks = successOrders.filter(o => o.tipe_layanan === 'Kirim Barang').length;

            const getWeekNumber = (d) => {
                const date = new Date(d.getTime());
                date.setHours(0, 0, 0, 0);
                date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
                const week1 = new Date(date.getFullYear(), 0, 4);
                return 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
            };

            const groupedByDate = {};
            flattenedHistory.forEach(o => {
                const dateObj = new Date(o._actionTime || o.created_at);
                let dateStr;
                if (courierChartPeriod === 'weekly') {
                    dateStr = `Mg ${getWeekNumber(dateObj)}, ${dateObj.getFullYear()}`;
                } else if (courierChartPeriod === 'monthly') {
                    dateStr = dateObj.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
                } else if (courierChartPeriod === 'yearly') {
                    dateStr = dateObj.getFullYear().toString();
                } else {
                    dateStr = dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
                }

                if (!groupedByDate[dateStr]) groupedByDate[dateStr] = { timeLabel: dateStr, success: 0, failed: 0, cancelled: 0 };

                if (o._viewMode === 'final' && o.status === 'completed') groupedByDate[dateStr].success += 1;
                else if (o._viewMode === 'final' && o.status === 'cancelled') groupedByDate[dateStr].cancelled += 1;
                else if (o._viewMode === 'failed') groupedByDate[dateStr].failed += 1;
            });
            const trendDataTime = Object.values(groupedByDate);

            return {
                trendDataTime,
                total: totalAction, sukses: countSukses,
                belanjaSks, ojekSks, kirimSks,
                batal: countBatal, gagal: countGagal,
                persenSukses: totalAction > 0 ? ((countSukses / totalAction) * 100).toFixed(1) : 0,
                persenBatal: totalAction > 0 ? ((countBatal / totalAction) * 100).toFixed(1) : 0,
                persenGagal: totalAction > 0 ? ((countGagal / totalAction) * 100).toFixed(1) : 0,
                pendapatan: totalPendapatan, bersih: bersihPendapatan, potongan: totalPotongan, potonganAdmin, potonganKas, adminProfitShare: Number(adminProfitShare) || 0, kasShare: Number(kasShare) || 0, denda, talangan: totalTalanganKeluar, history: flattenedHistory
            };
        } catch { return { total: 0, sukses: 0, belanjaSks: 0, ojekSks: 0, kirimSks: 0, batal: 0, gagal: 0, persenSukses: 0, persenBatal: 0, persenGagal: 0, pendapatan: 0, bersih: 0, potongan: 0, potonganAdmin: 0, potonganKas: 0, adminProfitShare: 0, kasShare: 0, denda: 0, talangan: 0, history: [] }; }
    }, [courierAnalyticsOrders, courierFilterPeriod, courierFilterStartDate, courierFilterEndDate, courierFilterService, courierChartPeriod, adminProfitShare, kasShare, user?.id]);

    const handleDispatch = async (orderId) => {
        const courierId = dispatchInputs[`${orderId}_courier`];
        const fee = dispatchInputs[`${orderId}_fee`];
        if (!courierId || !fee) return showNotif("Pilih Kurir & isi Ongkos Jasa dulu bro!", "error");
        try {
            setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: "processing", assigned_courier_id: courierId, delivery_fee: parseFloat(fee || 0), kendala_info: null, dispatched_at: new Date().toISOString() } : o));
            const { error } = await supabase.rpc('admin_dispatch_order', { p_order_id: orderId, p_courier_id: courierId, p_delivery_fee: parseFloat(fee) });
            if (error) throw error;
            setDispatchInputs(prev => ({ ...prev, [`${orderId}_courier`]: "", [`${orderId}_fee`]: "" }));
            showNotif("Tugas & Ongkir terkirim ke kurir!", "success");
        } catch { showNotif(`Gagal lempar order`, "error"); }
    };

    const cancelPendingOrder = async (orderId) => {
        const { value: cancelReason } = await Swal.fire({
            title: 'Batalkan Pesanan?',
            text: 'Tuliskan alasan spesifik kenapa orderan ini dibatalkan:',
            input: 'textarea',
            inputPlaceholder: 'Contoh: Stok kosong, Toko tutup, Pelanggan membatalkan...',
            showCancelButton: true,
            confirmButtonText: 'Ya, Batalkan',
            cancelButtonText: 'Tidak',
            confirmButtonColor: '#d33',
            inputValidator: (value) => {
                if (!value) return 'Alasan pembatalan wajib diisi!'
            }
        });

        if (cancelReason) {
            try {
                const alasanBatal = `Dibatalkan Admin: ${cancelReason}`;
                setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: "cancelled", kendala_info: alasanBatal } : o));
                const { error } = await supabase.rpc("admin_cancel_order", { p_order_id: orderId, p_alasan: alasanBatal });
                if (error) throw error; showNotif("Order dibatalkan oleh Admin!", "success");
            } catch { showNotif(`Gagal batal order`, "error"); }
        }
    };

    const submitEditOrder = async () => {
        try {
            // 1. Susun baris belanjaan murni dengan bullet penanda otomatis
            const cleanLinesText = editLines
                .filter(line => line.trim().length > 0)
                .map((line, i) => `${i + 1}. ${line}`)
                .join('\n');

            // 2. Bungkus kembali ke format asli template jastip lo
            const finalText = `Format Belanja/Jastip:\n${cleanLinesText}\n\nNote: ${editNote.trim()}`;

            const { error: resumeError } = await supabase.rpc('courier_resume_processing', { p_order_id: editingOrder.id });
            if (resumeError) throw resumeError;
            const { error } = await supabase.from("orders").update({ raw_order_text: finalText, kendala_info: null }).eq("id", editingOrder.id);
            if (error) throw error; setIsEditModalOpen(false); showNotif("Pesanan di-update, orderan lanjut jalan!", "success");
        } catch { showNotif(`Gagal update pesanan`, "error"); }
    };

    const submitEditTitipan = async () => {
        try {
            const cleanTitipan = titipanLines.filter(line => line.trim().length > 0);
            let rawText = editingTitipanOrder.text || "";

            const titipanRegex = /\s*Titipan:\s*([\s\S]*)/i;
            if (titipanRegex.test(rawText)) {
                rawText = rawText.replace(titipanRegex, '').trim();
            }

            let finalText = rawText;
            if (cleanTitipan.length > 0) {
                const titipanStr = cleanTitipan.map(t => t).join("\n");
                finalText += `\n\nTitipan:\n${titipanStr}`;
            }

            const { error } = await supabase.from("orders").update({ raw_order_text: finalText }).eq("id", editingTitipanOrder.id);
            if (error) throw error;

            setIsTitipanModalOpen(false);
            showNotif("Titipan berhasil di-update!", "success");
        } catch { showNotif(`Gagal update titipan`, "error"); }
    };

    const submitCancelOrder = async () => {
        const { value: cancelReason } = await Swal.fire({
            title: 'Batalkan Pesanan?',
            text: 'Tuliskan alasan spesifik kenapa orderan ini dibatalkan:',
            input: 'textarea',
            inputPlaceholder: 'Contoh: Stok kosong, Toko tutup...',
            showCancelButton: true,
            confirmButtonText: 'Ya, Batalkan',
            cancelButtonText: 'Tidak',
            confirmButtonColor: '#d33',
            inputValidator: (value) => {
                if (!value) return 'Alasan pembatalan wajib diisi!'
            }
        });

        if (cancelReason) {
            try {
                const alasanBatal = `Dibatalkan: ${cancelReason}`;
                setAllOrders(prev => prev.map(o => o.id === editingOrder.id ? { ...o, status: "cancelled", kendala_info: alasanBatal } : o));
                const { error } = await supabase.rpc("admin_cancel_order", { p_order_id: editingOrder.id, p_alasan: alasanBatal });
                if (error) throw error; setIsEditModalOpen(false); showNotif("Pesanan berhasil DIBATALKAN!", "success");
            } catch { showNotif(`Gagal membatalkan`, "error"); }
        }
    };

    const handleDeleteOrder = async (orderId) => {
        const { value: text } = await Swal.fire({
            title: "Hapus Permanen?",
            input: "textarea",
            inputLabel: "Alasan penghapusan",
            inputPlaceholder: "Tuliskan alasan...",
            inputAttributes: {
                "aria-label": "Tuliskan alasan penghapusan di sini"
            },
            showCancelButton: true,
            confirmButtonColor: "#d33",
            cancelButtonColor: "#3085d6",
            confirmButtonText: "Ya, Hapus",
            cancelButtonText: "Batal",
            inputValidator: (value) => {
                if (!value) {
                    return "Anda harus mengisi alasan penghapusan!";
                }
            }
        });

        if (text) {
            try {
                const { error } = await supabase.rpc('admin_soft_delete_order', {
                    p_order_id: orderId,
                    p_alasan: 'Dihapus Permanen: ' + text
                });
                if (error) throw error;
                setAllOrders(prev => prev.filter(o => o.id !== orderId));
                setAdminHistoricalOrders(prev => prev.filter(o => o.id !== orderId));
                setCourierHistoricalOrders(prev => prev.filter(o => o.id !== orderId));
                showNotif("Orderan berhasil dihapus permanen!", "success");
            } catch (err) {
                console.error(err);
                showNotif(`Gagal menghapus: ${err.message}`, "error");
            }
        }
    };

    const submitManualOrder = async (payloadText, groupCourierIds = []) => {
        const finalOrderText = typeof payloadText === 'string' ? payloadText : manualForm.text;
        if (!manualForm.name || !manualForm.wa || !finalOrderText) return showNotif("Nama, WA dan Pesanan wajib diisi!", "error");
        const normalizedPhone = normalizeCustomerPhone(manualForm.wa);
        if (normalizedPhone.length < 8) return showNotif("Nomor WhatsApp tidak valid", "error");
        const isGroupOrder = groupCourierIds.length > 0;
        if (isGroupOrder && groupCourierIds.length < 2) return showNotif("Group order wajib memilih minimal dua kurir.", "error");
        if (isGroupOrder && manualImages.length > 0) return showNotif("Foto belum didukung untuk group order. Hapus foto dulu sebelum menyimpan.", "error");
        setIsUploadingManual(true);
        try {
            if (isGroupOrder) {
                const { error } = await supabase.rpc('admin_create_group_manual_order', {
                    p_customer_name: manualForm.name.trim(),
                    p_customer_wa: normalizedPhone,
                    p_customer_address: manualForm.address.trim(),
                    p_raw_order_text: finalOrderText,
                    p_tipe_layanan: manualForm.type,
                    p_subtotal_items: 0,
                    p_delivery_fee: parseFloat(manualForm.fee || 0),
                    p_courier_ids: groupCourierIds,
                    p_items: null,
                });
                if (error) throw error;

                setIsManualModalOpen(false); setManualForm({ name: '', wa: '', address: '', text: '', type: 'Belanja', fee: '', courier: '', customerId: null }); setManualImages([]);
                showNotif("Group order berhasil dibuat dan dibagi ke kurir!", "success");
                return;
            }

            let uploadedImageUrls = [];

            // Loop upload semua gambar yang dipilih
            if (manualImages && manualImages.length > 0) {
                for (let i = 0; i < manualImages.length; i++) {
                    const file = manualImages[i];
                    const fileExt = file.name.split('.').pop();
                    const fileName = `manual_${crypto.randomUUID()}.${fileExt}`;
                    const { error: uploadError } = await supabase.storage.from('order-images').upload(fileName, file);
                    if (uploadError) throw uploadError;
                    const { data: publicUrlData } = supabase.storage.from('order-images').getPublicUrl(fileName);
                    uploadedImageUrls.push(publicUrlData.publicUrl);
                }
            }

            const isDirectDispatch = manualForm.courier && manualForm.fee;
            const { error } = await supabase.rpc("admin_create_manual_order_v3", {
                p_customer_id: manualForm.customerId || null,
                p_customer_name: manualForm.name.trim(),
                p_customer_wa: normalizedPhone,
                p_customer_address: manualForm.address.trim(),
                p_raw_order_text: finalOrderText,
                p_tipe_layanan: manualForm.type,
                p_status: isDirectDispatch ? 'processing' : 'pending',
                p_delivery_fee: isDirectDispatch ? parseFloat(manualForm.fee || 0) : 0,
                p_image_url: uploadedImageUrls.length > 0 ? uploadedImageUrls.join(',') : null,
                p_assigned_courier_id: isDirectDispatch ? manualForm.courier : null,
                p_dispatched_at: isDirectDispatch ? new Date().toISOString() : null,
                p_inputted_by: user ? user.name : null,
            });
            if (error) throw error;

            setIsManualModalOpen(false); setManualForm({ name: '', wa: '', address: '', text: '', type: 'Belanja', fee: '', courier: '', customerId: null }); setManualImages([]);
            showNotif(isDirectDispatch ? "Order Dibuat & Langsung Jalan!" : "Order manual berhasil ditambahkan!", "success");
        } catch (error) {
            console.error('Gagal membuat order manual:', error);
            showNotif(error.message || 'Gagal bikin order', 'error');
        } finally { setIsUploadingManual(false); }
    };

    const copyFormat = (type) => {
        let text = "";
        if (type === 'ojek') text = "Alamat Jemput:\nAlamat Tujuan:\nNote/Patokan Titik Jemput:\n";
        if (type === 'kirim') text = "Nama/Jenis Barang:\nAlamat Pengambilan:\nAlamat Tujuan:\nNama Penerima:\nNote:\n";
        if (type === 'jastip') text = "List belanjaan secara spesifik:\n1. \n2. \n3. \nNote:";
        navigator.clipboard.writeText(text); showNotif("Format berhasil di-copy!", "success");
    };

    // [parseJastipItems, parseJastipNote, parseJastipItemsObjects sudah dipindahkan ke src/utils/helpers.js]

    // 4. Kalkulator Total Belanjaan
    const calculateJastipTotal = (orderId, rawText) => {
        return parseJastipItemsObjects(rawText).reduce((sum, itemObj, idx) => {
            const userPrice = jastipPrices[`${orderId}_${idx}`];
            const finalPrice = (userPrice !== undefined && userPrice !== "") ? parseFloat(userPrice) : itemObj.defaultPrice;
            return sum + (finalPrice || 0);
        }, 0);
    };
    // =========================================================================

    const submitKendala = async () => {
        let kendalaNote = kendalaForm.text;
        if (kendalaForm.type === 'Belanja' && kendalaForm.jastipItems) {
            const itemsKendala = kendalaForm.jastipItems.filter(i => i.isKendala).map(i => `- ${i.text}: ${i.note}`).join('\n');
            kendalaNote = itemsKendala ? `Barang Kosong/Terkendala:\n${itemsKendala}` : kendalaForm.text;
        }
        if (!kendalaNote) return showNotif("Harap isi keterangan kendala!", "error");
        try {
            setAllOrders(prev => prev.map(o => o.id === kendalaForm.id ? { ...o, status: 'hold', kendala_info: kendalaNote } : o));
            const { error } = await supabase.rpc('courier_report_hold', { p_order_id: kendalaForm.id, p_kendala: kendalaNote });
            if (error) throw error; setIsKendalaModalOpen(false); showNotif("Kendala dilaporkan ke Admin!", "success");
        } catch { showNotif(`Gagal lapor kendala`, "error"); }
    };

    const submitTidakBisaLanjut = async (orderId) => {
        try {
            const order = allOrders.find(o => o.id === orderId);
            const payloadKurirGagal = { id: user.id, name: user.name, reason: order.kendala_info || "Menyerah karena kendala", time: new Date().toISOString() };
            const currentFailed = Array.isArray(order.failed_couriers) ? order.failed_couriers : [];
            const newFailed = [...currentFailed, payloadKurirGagal];
            setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: "waiting_customer", failed_couriers: newFailed } : o));
            const { error } = await supabase.rpc('courier_give_up', { p_order_id: orderId, p_courier_data: payloadKurirGagal });
            if (error) throw error; showNotif("Order dilepas.", "success");
        } catch { showNotif(`Gagal update`, "error"); }
    };

    const handleLanjutProsesKendala = async (orderId) => {
        try {
            setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: "processing" } : o));
            const { error } = await supabase.rpc('courier_resume_processing', { p_order_id: orderId });
            if (error) throw error; showNotif("Order dilanjutkan kembali!", "success");
        } catch { showNotif(`Gagal update`, "error"); }
    };

    // GENERATOR STRUK: logika canvas dipindahkan ke src/utils/receiptGenerator.js
    const generateAndCopyReceipt = async (order) => {
        if (order.is_group_order) {
            const { data, error } = await supabase.rpc('admin_get_group_bill', { p_order_id: order.id });
            if (error) throw error;
            return generateReceiptBlob({ ...order, group_bill: data }, {}, {});
        }
        const courier = couriersList.find(c => c.id === order.assigned_courier_id) || {};
        return generateReceiptBlob(order, courier, jastipPrices);
    };
    const handleEditOngkirAdmin = (order) => {
        setEditOngkirModal({ isOpen: true, order: order, newOngkir: order.delivery_fee || '' });
    };

    const submitEditOngkirAdmin = async () => {
        const { order, newOngkir } = editOngkirModal;
        if (!newOngkir) return showNotif('Ongkir baru wajib diisi!', 'error');

        try {
            const parsedOngkir = parseInt(newOngkir);
            const { error } = await supabase.rpc('admin_edit_delivery_fee', {
                p_order_id: order.id,
                p_fee: parsedOngkir
            });
            if (error) throw error;

            const adminFeeNote = `[ADMIN_ONGKIR_EDITED] Ongkir order ini diedit admin menjadi Rp ${parsedOngkir.toLocaleString('id-ID')}.`;
            const nextBillDetails = [order.bill_details, adminFeeNote].filter(Boolean).join('\n');
            const { error: noteError } = await supabase.from('orders').update({
                bill_details: nextBillDetails
            }).eq('id', order.id);
            if (noteError) throw noteError;

            setAllOrders(prev => prev.map(o => o.id === order.id ? {
                ...o,
                delivery_fee: parsedOngkir,
                bill_details: nextBillDetails
            } : o));
            showNotif("Ongkir berhasil diubah admin", "success");
            setEditOngkirModal({ isOpen: false, order: null, newOngkir: '' });
        } catch (err) {
            console.error("Gagal update ongkir admin:", err);
            showNotif("Gagal mengubah ongkir", "error");
        }
    };

    const handleKirimTagihanKeCustomer = async (order) => {
        if (order.is_group_order && order.group_bill_ready !== true) {
            return showNotif('Belum semua kurir mengirim bill. Struk customer belum boleh dikirim.', 'error');
        }
        showNotif("Membuat Struk Tagihan HD...", "success");
        try {
            const blob = await generateAndCopyReceipt(order);
            try {
                await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
                showNotif("Struk Gambar Otomatis Di-copy! Silakan Paste (Ctrl+V) di WA.", "success");
            } catch {
                const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `Struk_${order.id}.png`; a.click();
                showNotif("Struk di-download! Silakan kirimkan ke WA Customer.", "success");
            }

            if (order.is_group_order) {
                await supabase.rpc('admin_send_group_bill', { p_order_id: order.id });
            } else {
                await supabase.from("orders").update({ bill_sent: true }).eq("id", order.id);
            }

            let phone = order.customer_wa.replace(/\D/g, '');
            if (phone.startsWith('08')) { phone = '62' + phone.substring(1); }

            const courier = couriersList.find(c => c.id === order.assigned_courier_id) || {};
            let textBank = "";
            if (courier.bank_name && courier.account_number) textBank += `\n - ${courier.bank_name}: ${courier.account_number} a/n ${courier.full_name}`;
            if (courier.bank_name_2 && courier.account_number_2) textBank += `\n - ${courier.bank_name_2}: ${courier.account_number_2} a/n ${courier.full_name}`;
            if (textBank === "") textBank = "\n - Silakan hubungi admin untuk info rekening.";

            const serviceName = order.tipe_layanan === 'Belanja' ? 'Belanja/Jastip' : (order.tipe_layanan === 'Antar Jemput' ? 'Antar Jemput/Ojek' : 'Kirim Barang');
            const waText = encodeURIComponent(`Berikut adalah struk tagihan untuk Layanan ${serviceName} anda.\n\nPembayaran via transfer:${textBank}\n\nTerima kasih telah menggunakan layanan TutahTitah.`);
            window.open(`https://wa.me/${phone}?text=${waText}`, '_blank');
        } catch { showNotif("Gagal membuat struk gambar.", "error"); }
    };

    const handleKirimTagihanKeAdmin = async (order) => {
        let finalFee = dispatchInputs[`${order.id}_updateFee`] !== undefined ? dispatchInputs[`${order.id}_updateFee`] : order.delivery_fee;
        if (!finalFee) return showNotif("WAJIB memastikan nominal ongkos jasa!", "error");

        let detailText = "";
        let finalTotalPrice = 0;

        if (order.tipe_layanan === 'Belanja') {
            const rawItemsObj = parseJastipItemsObjects(order.raw_order_text);

            //  VALIDASI HARGA HARUS TERISI & LEBIH DARI 0
            for (let idx = 0; idx < rawItemsObj.length; idx++) {
                const userPrice = jastipPrices[`${order.id}_${idx}`];
                const hasUserPrice = userPrice !== undefined && userPrice !== "";
                const finalPrice = hasUserPrice ? parseFloat(userPrice) : rawItemsObj[idx].defaultPrice;

                if (Number.isNaN(finalPrice) || finalPrice < 0 || (!hasUserPrice && finalPrice === 0)) {
                    Swal.fire({
                        icon: 'error',
                        title: 'Harga Belum Lengkap! ',
                        text: 'Terdapat produk yang harganya belum diisi. Jika memang gratis, ketik angka 0!',
                        confirmButtonColor: '#004aad'
                    });
                    return;
                }
            }

            finalTotalPrice = calculateJastipTotal(order.id, order.raw_order_text);
            rawItemsObj.forEach((itemObj, idx) => {
                const userPrice = jastipPrices[`${order.id}_${idx}`];
                const finalPrice = (userPrice !== undefined && userPrice !== "") ? parseFloat(userPrice) : itemObj.defaultPrice;
                detailText += `- ${itemObj.name}: Rp ${(finalPrice || 0).toLocaleString('id-ID')}\n`;
            });
        } else if (order.tipe_layanan === 'Antar Jemput') {
            const ojekData = parseOjekDetails(order.raw_order_text);
            if (ojekData) detailText += `Titik Jemput: ${ojekData.jemput}\nTujuan: ${ojekData.tujuan}\n`;

            const titipanObj = parseTitipanObjects(order.raw_order_text);
            if (titipanObj.length > 0) {
                detailText += `\nTitipan Belanja:\n`;
                for (let idx = 0; idx < titipanObj.length; idx++) {
                    const userPrice = jastipPrices[`${order.id}_titipan_${idx}`];
                    const hasUserPrice = userPrice !== undefined && userPrice !== "";
                    const finalPrice = hasUserPrice ? parseFloat(userPrice) : titipanObj[idx].defaultPrice;

                    if (Number.isNaN(finalPrice) || finalPrice < 0 || (!hasUserPrice && finalPrice === 0)) {
                        Swal.fire({
                            icon: 'error',
                            title: 'Harga Titipan Belum Lengkap! ',
                            text: 'Terdapat barang titipan yang harganya belum diisi. Jika memang gratis, ketik angka 0!',
                            confirmButtonColor: '#004aad'
                        });
                        return;
                    }
                    finalTotalPrice += finalPrice;
                    detailText += `- ${titipanObj[idx].name}: Rp ${(finalPrice || 0).toLocaleString('id-ID')}\n`;
                }
            }
        } else if (order.tipe_layanan === 'Kirim Barang') {
            const kirimData = parseKirimDetails(order.raw_order_text);
            if (kirimData) detailText += `Barang: ${kirimData.barang}\nAmbil: ${kirimData.ambil}\nTujuan: ${kirimData.tujuan}\nPenerima: ${kirimData.penerima}\nNote: ${kirimData.note}\n`;

            const titipanObj = parseTitipanObjects(order.raw_order_text);
            if (titipanObj.length > 0) {
                detailText += `\nTitipan Belanja:\n`;
                for (let idx = 0; idx < titipanObj.length; idx++) {
                    const userPrice = jastipPrices[`${order.id}_titipan_${idx}`];
                    const hasUserPrice = userPrice !== undefined && userPrice !== "";
                    const finalPrice = hasUserPrice ? parseFloat(userPrice) : titipanObj[idx].defaultPrice;

                    if (Number.isNaN(finalPrice) || finalPrice < 0 || (!hasUserPrice && finalPrice === 0)) {
                        Swal.fire({
                            icon: 'error',
                            title: 'Harga Titipan Belum Lengkap! ',
                            text: 'Terdapat barang titipan yang harganya belum diisi. Jika memang gratis, ketik angka 0!',
                            confirmButtonColor: '#004aad'
                        });
                        return;
                    }
                    finalTotalPrice += finalPrice;
                    detailText += `- ${titipanObj[idx].name}: Rp ${(finalPrice || 0).toLocaleString('id-ID')}\n`;
                }
            }
        }

        try {
            // OPTIMISTIC UPDATE: Update state lokal seketika agar tidak ada delay UI
            setAllOrders(prev => prev.map(o => o.id === order.id ? {
                ...o, status: "delivering", total_price: parseFloat(finalTotalPrice || 0), delivery_fee: parseFloat(finalFee || 0), bill_details: detailText
            } : o));

            const { error } = await supabase.rpc('courier_submit_bill', {
                p_order_id: order.id,
                p_total_price: parseFloat(finalTotalPrice || 0),
                p_delivery_fee: parseFloat(finalFee || 0),
                p_bill_details: detailText
            });

            if (error) throw error;
            showNotif("Rincian tagihan berhasil diteruskan ke Admin!", "success");
        } catch { showNotif(`Gagal kirim tagihan`, "error"); }
    };

    const handleCompleteOrder = async (order) => {
        // GEMBOK ATURAN BARU: CEK APAKAH ADMIN SUDAH KIRIM STRUK KE CUSTOMER
        if (!order.bill_sent) {
            return showNotif("Gagal: Admin belum mengirimkan struk tagihan ke customer!", "error");
        }

        let finalTotalPrice = order.total_price;
        let finalFee = dispatchInputs[`${order.id}_updateFee`] !== undefined ? dispatchInputs[`${order.id}_updateFee`] : order.delivery_fee;
        if (order.tipe_layanan === 'Belanja' && order.status !== 'delivering') finalTotalPrice = calculateJastipTotal(order.id, order.raw_order_text);
        if ((order.tipe_layanan === 'Antar Jemput' || order.tipe_layanan === 'Kirim Barang') && order.status !== 'delivering') {
            const titipanObj = parseTitipanObjects(order.raw_order_text);
            finalTotalPrice = titipanObj.reduce((sum, itemObj, idx) => {
                const userPrice = jastipPrices[`${order.id}_titipan_${idx}`];
                const finalPrice = (userPrice !== undefined && userPrice !== "") ? parseFloat(userPrice) : itemObj.defaultPrice;
                return sum + (finalPrice || 0);
            }, 0);
        }
        if (!finalFee) return showNotif("Kurir WAJIB memastikan nominal ongkos jasa!", "error");

        try {
            setAllOrders(prev => prev.map(o => o.id === order.id ? { ...o, status: "completed", total_price: parseFloat(finalTotalPrice || 0), delivery_fee: parseFloat(finalFee || 0), completed_at: new Date().toISOString() } : o));
            const { error } = await supabase.rpc('admin_complete_order', { p_order_id: order.id, p_total_price: finalTotalPrice, p_delivery_fee: finalFee });
            if (error) throw error; showNotif(`Sukses! Data keuangan tersimpan.`, "success");
        } catch { showNotif(`Gagal menyelesaikan order`, "error"); }
    };


    // --- Beban kerja kurir live (derived state) ---
    const activeCourierCounts = useMemo(() => {
        const counts = {};
        allOrders.forEach(o => {
            if (['processing', 'hold', 'delivering'].includes(o.status) && o.assigned_courier_id) {
                counts[o.assigned_courier_id] = (counts[o.assigned_courier_id] || 0) + 1;
            }
        });
        return counts;
    }, [allOrders]);
    // [ServiceBadge, SimpleTooltip, CustomCourierSelect dipindahkan ke src/components/]

    const chatData = useLiveChat(user);
    const { fetchCCTVChats } = chatData;
    const [isMonitoringChatOpen, setIsMonitoringChatOpen] = useState(false);
    const handleRefreshCCTVChats = useCallback((options) => fetchCCTVChats(options), [fetchCCTVChats]);
    const handleLoadMoreCCTVChats = useCallback(() => fetchCCTVChats({ append: true }), [fetchCCTVChats]);

    // Update document title when there are unread chats
    useEffect(() => {
        if (chatData?.unreadCount > 0) {
            document.title = `(${chatData.unreadCount}) Pesan Baru - Aplikasi Tutah Titah`;
        } else {
            document.title = "Aplikasi Tutah Titah";
        }
    }, [chatData?.unreadCount]);

    if (!user) {
        return (
            <LoginPage
                notif={notif}
                needsInitialSetup={needsInitialSetup}
                isSetupMode={isSetupMode}
                setIsSetupMode={setIsSetupMode}
                hrForm={hrForm}
                setHrForm={setHrForm}
                isSubmittingHr={isSubmittingHr}
                submitRegisterEmployee={submitRegisterEmployee}
                isKurirApp={isKurirApp}
                handleLogin={handleLogin}
                handleForgotPassword={handleForgotPassword}
                emailInput={emailInput}
                setEmailInput={setEmailInput}
                pinInput={pinInput}
                setPinInput={setPinInput}
                isLoggingIn={isLoggingIn}
            />
        );
    }

    // Deteksi apakah kurir dibekukan
    const isSuspended = courierProfile?.pin?.startsWith('BANNED_');

    if (isSuspended) {
        return (
            <div className="min-h-screen bg-red-50 flex flex-col items-center justify-center p-6 text-center">
                <div className="w-24 h-24 mb-6 text-red-500 bg-red-100 rounded-full flex items-center justify-center text-4xl shadow-md border-4 border-white">

                </div>
                <h1 className="text-3xl font-black text-red-700 mb-3 tracking-tight">AKUN DIBEKUKAN</h1>
                <p className="text-red-900/80 mb-8 max-w-sm mx-auto font-medium leading-relaxed">
                    Akses Anda ke sistem telah ditangguhkan sementara. Silakan hubungi tim Admin atau Manajemen Tutah Titah untuk informasi lebih lanjut dan proses pemulihan akun.
                </p>
                <button
                    onClick={() => supabase.auth.signOut()}
                    className="px-8 py-3.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-lg transition transform hover:scale-105 active:scale-95"
                >
                    Keluar Aplikasi
                </button>
            </div>
        );
    }

    return (
        <div className={`min-h-screen font-sans text-gray-800 flex flex-col ${user?.role === 'courier' ? 'bg-[#eef3fb]' : 'bg-gray-50'}`}>
            {/* Pasang Toaster di sini biar notifnya bisa melayang di seluruh aplikasi */}
            <Toaster
                position="top-center"
                toastOptions={{
                    duration: 3000,
                    style: {
                        background: '#333',
                        color: '#fff',
                        borderRadius: '10px',
                    },
                }}
            />
            <style>{`@media print { body * { visibility: hidden; } #analytics-export-area, #analytics-export-area * { visibility: visible; } #analytics-export-area { position: absolute; left: 0; top: 0; width: 100%; padding: 20px; background: white; } .no-print { display: none !important; } .print-break { page-break-inside: avoid; } }`}</style>
            <NotifToast notif={notif} className="no-print" />

            {/* TOP NAVIGATION */}
            {user?.role === 'courier' ? (
                /* COURIER HEADER - Only shown on Tugas tab */
                courierMainTab === 'tugas' && (
                    <div className="no-print md:hidden sticky top-0 z-40 bg-white px-4 sm:px-6 py-3 flex justify-between items-center shadow-sm border-b border-gray-100">
                        <div className="flex items-center gap-2.5">
                            {/* Logo bulat Tutahtitah */}
                            <div className="w-10 h-10 bg-[#004aad] rounded-full flex items-center justify-center shadow-md overflow-hidden p-1.5 shrink-0 ring-2 ring-[#ffde59] ring-offset-1 ring-offset-white">
                                <img src="/logo-tutahtitah-biru.webp" alt="Logo Tutahtitah" className="w-full h-full object-contain" />
                            </div>
                            <div>
                                <div className="flex items-center gap-1.5">
                                    <h1 className="text-sm font-bold text-[#004aad] leading-tight truncate max-w-[120px] sm:max-w-xs">{user?.name}</h1>
                                    <span className="bg-[#ffde59] text-[#004aad] text-[8px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider leading-none">Kurir</span>
                                </div>
                                <p className="text-[10px] text-gray-400 font-medium">Tutahtitah Mitra Delivery</p>
                            </div>
                        </div>
                        {/* Tanggal & Toggle di sisi kanan */}
                        <div className="text-right shrink-0">
                            <p className="text-[10px] font-bold text-[#004aad] leading-tight capitalize">
                                {new Date().toLocaleDateString('id-ID', { weekday: 'long' })}
                            </p>
                            <p className="text-[10px] font-bold text-gray-500 leading-tight mb-1">
                                {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}
                            </p>
                            {(() => {
                                const isOnline = couriersList.find(c => c.id === user?.id)?.is_online || false;
                                return (
                                    <div className="flex items-center gap-1.5 justify-end cursor-pointer" onClick={() => toggleCourierOnlineStatus(isOnline)}>
                                        <span className={`text-[8px] font-bold ${isOnline ? 'text-emerald-600' : 'text-gray-400'}`}>
                                            {isOnline ? 'ONLINE' : 'OFFLINE'}
                                        </span>
                                        <div className={`w-7 h-3.5 flex items-center rounded-full p-0.5 transition-colors ${isOnline ? 'bg-emerald-500' : 'bg-gray-300'}`}>
                                            <div className={`bg-white w-2.5 h-2.5 rounded-full shadow-sm transform transition-transform ${isOnline ? 'translate-x-3.5' : 'translate-x-0'}`}></div>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                )
            ) : (
                /* ADMIN HEADER */
                <div className="no-print bg-white px-4 sm:px-6 py-3 shadow-sm flex justify-between items-center sticky top-0 z-40 border-b border-gray-200">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-[#004aad] rounded-full flex items-center justify-center shadow-sm overflow-hidden p-1 shrink-0">
                            <img src="/logo-tutahtitah-biru.webp" alt="Logo" className="w-full h-full object-contain" />
                        </div>
                        <div>
                            <h1 className="font-bold text-gray-900 leading-tight truncate max-w-[150px] sm:max-w-xs">{user?.name}</h1>
                            <p className="text-[10px] sm:text-xs text-[#004aad] font-bold uppercase tracking-wider">Pusat Komando</p>
                        </div>
                    </div>
                    <button onClick={handleLogout} className="text-red-500 bg-red-50 hover:bg-red-500 hover:text-white font-bold px-4 py-2 rounded-xl text-xs transition border border-red-100 shrink-0">Logout</button>
                </div>
            )}

            <div className="flex-1">

                {/* ===================================== */}
                {/* ADMIN VIEW */}
                {/* ===================================== */}
                {user.role === "admin" && (
                    <div className="max-w-7xl mx-auto pb-20 md:pb-0 h-full flex flex-col">
                        <AdminNav adminMainTab={adminMainTab} setAdminMainTab={setAdminMainTab} unreadChatCount={chatData.unreadCount} />

                        <div className="p-4 sm:p-6 flex-1 relative">


                            {/* TAB HRD / MANAJEMEN TIM KHUSUS ADMIN */}
                            {/*  [LEVEL 2 #10] Di-extract ke src/pages/admin/AdminTimTab.jsx */}
                            {adminMainTab === 'tim' && (
                                <div className="space-y-4">
                                    <div className="flex gap-2 overflow-x-auto whitespace-nowrap hide-scrollbar border-b border-slate-200 pb-2">
                                        <button onClick={() => setAdminTimSubTab('members')} className={`rounded-xl px-4 py-2 text-xs font-bold ${adminTimSubTab === 'members' ? 'bg-blue-800 text-white' : 'bg-white text-blue-800 border border-blue-100'}`}> Anggota Tim</button>
                                        {user.is_super_admin === true && [['daily', ' Absensi'], ['master-attendance', ' Data Master Attendance'], ['weekly', ' Gaji Mingguan'], ['leave', ' Izin & Cuti'], ['settings', ' Aturan & Shift']].map(([key, label]) => <button key={key} onClick={() => setAdminTimSubTab(key)} className={`rounded-xl px-4 py-2 text-xs font-bold ${adminTimSubTab === key ? 'bg-blue-800 text-white' : 'bg-white text-blue-800 border border-blue-100'}`}>{label}</button>)}
                                        <button onClick={() => setAdminTimSubTab('payment-settings')} className={`rounded-xl px-4 py-2 text-xs font-bold ${adminTimSubTab === 'payment-settings' ? 'bg-blue-800 text-white' : 'bg-white text-blue-800 border border-blue-100'}`}>Setting Pembayaran</button>
                                    </div>
                                    {adminTimSubTab === 'members' && <AdminTimTab
                                        allEmployees={allEmployees}
                                        hrSearch={hrSearch}
                                        setHrSearch={setHrSearch}
                                        courierRatingStats={courierRatingStats}
                                        onAddEmployee={() => { setHrForm({ id: null, role: 'courier', full_name: '', email: '', phone: '', pin: '', bank_name: '', account_number: '', bank_name_2: '', account_number_2: '' }); setIsHrModalOpen(true); }}
                                        onEditEmployee={openEditEmployee}
                                        onDeleteEmployee={handleDeleteEmployee}
                                        onRestoreEmployee={handleRestoreEmployee}
                                    />}
                                    {adminTimSubTab === 'daily' && user.is_super_admin === true && <DailyAttendanceMonitor currentUser={user} />}
                                    {adminTimSubTab === 'master-attendance' && user.is_super_admin === true && <AdminMasterAttendanceTab currentUser={user} />}
                                    {adminTimSubTab === 'weekly' && user.is_super_admin === true && <WeeklyPayrollSettlement currentUser={user} />}
                                    {adminTimSubTab === 'leave' && user.is_super_admin === true && <LeaveApprovalManager currentUser={user} />}
                                    {adminTimSubTab === 'settings' && user.is_super_admin === true && <AttendanceSettingsPanel currentUser={user} />}
                                    {adminTimSubTab === 'payment-settings' && <BusinessPaymentSettings supabase={supabase} isSuperAdmin={user.is_super_admin === true} />}
                                </div>
                            )}

                            {/* ====================================================== */}
                            {/* TAB PORTAL PUBLIK (UMKM & TESTIMONI) KHUSUS ADMIN */}
                            {/* ====================================================== */}
                            {/* [LEVEL 3 #11] Di-extract ke src/pages/admin/AdminPortalTab.jsx */}
                            {adminMainTab === 'portal' && (
                                <AdminPortalTab
                                    supabase={supabase}
                                    portalTab={portalTab}
                                    setPortalTab={setPortalTab}
                                    searchVerifiedToko={searchVerifiedToko}
                                    setSearchVerifiedToko={setSearchVerifiedToko}
                                    isPortalLoading={isPortalLoading}
                                    portalUmkmData={portalUmkmData}
                                    setPortalUmkmData={setPortalUmkmData}
                                    portalTestimoniData={portalTestimoniData}
                                    setPortalTestimoniData={setPortalTestimoniData}
                                    isLoadingTestimoni={isLoadingTestimoni}
                                    setIsLoadingTestimoni={setIsLoadingTestimoni}
                                    expandedStores={expandedStores}
                                    toggleStoreProducts={toggleStoreProducts}
                                />
                            )}

                            {/* TAB OPERASIONAL ADMIN */}
                            {adminMainTab === 'operasional' && (
                                <AdminOperasionalTab
                                    adminOperasionalTab={adminOperasionalTab}
                                    setAdminOperasionalTab={setAdminOperasionalTab}
                                    adminOperasionalSubTab={adminOperasionalSubTab}
                                    setAdminOperasionalSubTab={setAdminOperasionalSubTab}
                                    adminPendingOrders={adminPendingOrders}
                                    adminProcessingOrders={adminProcessingOrders}
                                    dispatchInputs={dispatchInputs}
                                    setDispatchInputs={setDispatchInputs}
                                    couriersList={couriersList}
                                    activeCourierCounts={activeCourierCounts}
                                    courierRatingStats={courierRatingStats}
                                    isCustomOrderOpen={isCustomOrderOpen}
                                    isTogglingCustomOrder={isTogglingCustomOrder}
                                    customOrderMerchantId={customOrderMerchantId}
                                    onCopyFormat={copyFormat}
                                    onToggleCustomOrder={handleToggleCustomOrder}
                                    onSetLightboxImg={setLightboxImg}
                                    onDispatch={handleDispatch}
                                    onCancelPendingOrder={cancelPendingOrder}
                                    onReplaceCourier={async (order) => {
                                        const newCourier = dispatchInputs[`${order.id}_courier_ganti`];
                                        if (!newCourier) return showNotif("Pilih kurir pengganti dulu!", "error");
                                        try {
                                            const { error } = await supabase.rpc('admin_dispatch_order', { p_order_id: order.id, p_courier_id: newCourier, p_delivery_fee: parseFloat(order.delivery_fee || 0) });
                                            if (error) throw error;
                                            showNotif("Berhasil ganti kurir & lanjut proses!", "success");
                                            setDispatchInputs({ ...dispatchInputs, [`${order.id}_courier_ganti`]: "" });
                                        } catch (err) { showNotif(`Gagal Ganti Kurir: ${err.message}`, "error"); }
                                    }}
                                    onEditOngkir={handleEditOngkirAdmin}
                                    onSendBillToCustomer={handleKirimTagihanKeCustomer}
                                    onEditOrder={openEditOrderModal}
                                    onOpenManualOrder={() => setIsManualModalOpen(true)}
                                    groupAssignments={groupAssignments}
                                    groupAssignmentLoading={groupAssignmentLoading}
                                    onLoadGroupAssignments={loadGroupAssignments}
                                    onRemoveGroupAssignment={removeGroupAssignment}
                                />
                            )}
                            {/* TAB RIWAYAT ADMIN */}
                            {/* [LEVEL 3 #12] Di-extract ke src/pages/admin/AdminRiwayatTab.jsx */}
                            {adminMainTab === 'riwayat' && (
                                <AdminRiwayatTab
                                    adminFilterPeriod={adminFilterPeriod}
                                    setAdminFilterPeriod={updateAdminFilterPeriod}
                                    adminFilterStartDate={adminFilterStartDate}
                                    setAdminFilterStartDate={updateAdminFilterStartDate}
                                    adminFilterEndDate={adminFilterEndDate}
                                    setAdminFilterEndDate={updateAdminFilterEndDate}
                                    adminFilterService={adminFilterService}
                                    setAdminFilterService={updateAdminFilterService}
                                    adminFilterStatus={adminFilterStatus}
                                    setAdminFilterStatus={updateAdminFilterStatus}
                                    adminFilterCourier={adminFilterCourier}
                                    setAdminFilterCourier={updateAdminFilterCourier}
                                    adminHistorySearch={adminHistorySearch}
                                    setAdminHistorySearch={updateAdminHistorySearch}
                                    adminHistoryLimit={adminHistoryLimit}
                                    setAdminHistoryLimit={setAdminHistoryLimit}
                                    adminAnalytics={adminAnalytics}
                                    adminHistoricalOrders={adminHistoricalOrders}
                                    couriersList={couriersList}
                                    isFetchingHistory={isFetchingHistory}
                                    orderRatings={orderRatings}
                                    user={user}
                                    loading={loading}
                                    setLightboxImg={setLightboxImg}
                                    onDeleteOrder={handleDeleteOrder}
                                    onFetchAllHistoricalOrders={fetchAllHistoricalOrders}
                                />
                            )}

                            {/* TAB ANALITIK ADMIN */}
                            {adminMainTab === 'laporan' && (
                                <AdminLaporanTab
                                    adminFilterPeriod={adminFilterPeriod}
                                    setAdminFilterPeriod={setAdminFilterPeriod}
                                    adminFilterStartDate={adminFilterStartDate}
                                    setAdminFilterStartDate={setAdminFilterStartDate}
                                    adminFilterEndDate={adminFilterEndDate}
                                    setAdminFilterEndDate={setAdminFilterEndDate}
                                    adminProfitShare={adminProfitShare}
                                    kasShare={kasShare}
                                    adminChartGrouping={adminChartGrouping}
                                    setAdminChartGrouping={setAdminChartGrouping}
                                    adminAnalytics={adminAnalytics}
                                    onUpdateGlobalSettings={updateGlobalSettings}
                                />
                            )}

                            {/* TAB CHAT ADMIN */}
                            {adminMainTab === 'chat' && (
                                <div className="absolute inset-0 bg-white md:rounded-2xl md:shadow-sm md:border md:border-gray-200 overflow-hidden md:m-4 flex flex-col h-[calc(100vh-140px)]">
                                    {chatData.activeChatId ? (
                                        <InternalChatRoom
                                            currentUser={user}
                                            chatId={chatData.activeChatId}
                                            participantName={chatData.chats.find(c => c.id === chatData.activeChatId)?.displayName}
                                            participantAvatar={chatData.chats.find(c => c.id === chatData.activeChatId)?.displayAvatar}
                                            participantSubtitle={chatData.chats.find(c => c.id === chatData.activeChatId)?.displaySubtitle}
                                            messages={chatData.messages}
                                            loading={chatData.loadingMessages}
                                            hasMoreMessages={chatData.hasMoreMessages}
                                            relevantOrders={chatData.relevantOrders}
                                            loadingOrders={chatData.loadingOrders}
                                            isChatClosed={false}
                                            isDisabledByAdmin={chatData.chats.find(c => c.id === chatData.activeChatId)?.isDisabledByAdmin}
                                            isUploading={false}
                                            onBack={() => chatData.setActiveChatId(null)}
                                            onSendMessage={chatData.handleSendMessage}
                                            onDeleteMessage={chatData.handleDeleteMessage}
                                            onUploadImage={chatData.handleUploadImage}
                                            onLoadMoreMessages={chatData.loadMoreMessages}
                                            onOpenOrderPicker={() => { }}
                                            onCloseOrderPicker={() => { }}
                                        />
                                    ) : (
                                        <InternalChatList
                                            currentUser={user}
                                            chats={chatData.chats}
                                            contacts={chatData.contacts}
                                            loading={chatData.loadingChats}
                                            loadingContacts={chatData.loadingContacts}
                                            onOpenChat={chatData.setActiveChatId}
                                            onFetchContacts={chatData.fetchContacts}
                                            onStartNewChat={chatData.handleStartNewChat}
                                            onDeleteChat={chatData.handleDeleteChat}
                                            onDeleteAllChats={chatData.handleDeleteAllChats}
                                            onMarkAsRead={chatData.handleMarkAsRead}
                                            onOpenMonitoring={() => setIsMonitoringChatOpen(true)}
                                        />
                                    )}
                                </div>
                            )}

                        </div>
                    </div>
                )}

                {/* ===================================== */}
                {/* COURIER VIEW */}
                {/* ===================================== */}
                {user.role === "courier" && (
                    <div className="w-full max-w-screen-xl mx-auto pb-24 md:pb-0">

                        {/*  TOP HEADER BAR (tablet & desktop only)  */}
                        <div className="no-print hidden md:flex items-center justify-between bg-[#004aad] px-6 py-3 shadow-lg">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow border-2 border-[#ffde59] p-1">
                                    <img src="/kurir-tutahtitah.webp" alt="Avatar" className="w-full h-full object-contain" />
                                </div>
                                <div>
                                    <p className="text-white font-bold text-sm leading-tight">{user?.name}</p>
                                    <span className="text-[#ffde59] text-[9px] font-bold uppercase tracking-wider">Mitra Kurir</span>
                                </div>
                            </div>
                            <button onClick={handleLogout} className="text-[10px] font-bold text-white/70 hover:text-white bg-white/10 hover:bg-white/20 border border-white/20 px-3 py-1.5 rounded-lg transition flex items-center gap-1.5">
                                 Keluar
                            </button>
                        </div>

                        {/*  LAYOUT CONTAINER: sidebar (lg) + content  */}
                        <div className="md:flex md:flex-row md:min-h-screen">

                            <CourierNav
                                courierMainTab={courierMainTab}
                                setCourierMainTab={setCourierMainTab}
                                activeOrdersCount={courierActiveOrders.length}
                                forwardedReportsCount={courierReports.filter(r => r.status === 'forwarded').length}
                                unreadChatCount={chatData.unreadCount}
                            />

                            {/*  MAIN CONTENT AREA  */}
                            <div className="flex-1 min-w-0 relative">

                                {/* TAB TUGAS */}
                                {courierMainTab === 'tugas' && (
                                    <CourierTugasAktifTab
                                        courierActiveOrders={courierActiveOrders}
                                        courierTugasSubTab={courierTugasSubTab}
                                        setCourierTugasSubTab={setCourierTugasSubTab}
                                        loading={loading}
                                        user={user}
                                        jastipPrices={jastipPrices}
                                        jastipChecked={jastipChecked}
                                        calculateJastipTotal={calculateJastipTotal}
                                        updateJastipPrice={updateJastipPrice}
                                        updateJastipChecked={updateJastipChecked}
                                        dispatchInputs={dispatchInputs}
                                        setDispatchInputs={setDispatchInputs}
                                        onSetLightboxImg={setLightboxImg}
                                        onOpenEditOrder={openEditOrderModal}
                                        onOpenEditTitipan={openEditTitipanModal}
                                        onOpenKendala={(order) => { const items = order.tipe_layanan === 'Belanja' ? parseJastipItemsObjects(order.raw_order_text).map(item => ({ text: item.name, isKendala: false, note: '' })) : []; setKendalaForm({ id: order.id, type: order.tipe_layanan, text: '', jastipItems: items }); setIsKendalaModalOpen(true); }}
                                        onSendBillToAdmin={handleKirimTagihanKeAdmin}
                                        onCompleteOrder={handleCompleteOrder}
                                        onGiveUp={submitTidakBisaLanjut}
                                        onContinueAfterIssue={handleLanjutProsesKendala}
                                        courierGroupAssignmentsLoading={courierGroupAssignmentsLoading}
                                        submittingGroupBillId={submittingGroupBillId}
                                        updatingGroupFeeId={updatingGroupFeeId}
                                        onUpdateGroupAssignmentFee={updateCourierGroupAssignmentFee}
                                        onSubmitGroupBill={submitCourierGroupBill}
                                    />
                                )}

                                {/* TAB ABSENSI & GAJI */}
                                {courierMainTab === 'attendance' && <CourierAttendanceTab currentUser={user} onOnlineStatusChange={handleCourierAttendanceOnlineChange} />}

                                {/* TAB RIWAYAT */}
                                {courierMainTab === 'riwayat' && (
                                    <CourierRiwayatTab
                                        courierFilterPeriod={courierFilterPeriod}
                                        setCourierFilterPeriod={updateCourierFilterPeriod}
                                        courierFilterService={courierFilterService}
                                        setCourierFilterService={updateCourierFilterService}
                                        courierFilterStartDate={courierFilterStartDate}
                                        setCourierFilterStartDate={updateCourierFilterStartDate}
                                        courierFilterEndDate={courierFilterEndDate}
                                        setCourierFilterEndDate={updateCourierFilterEndDate}
                                        courierHistorySearch={courierHistorySearch}
                                        setCourierHistorySearch={updateCourierHistorySearch}
                                        courierHistoryOrders={courierHistoryOrders}
                                        user={user}
                                        courierHistoryLimit={courierHistoryLimit}
                                        setCourierHistoryLimit={setCourierHistoryLimit}
                                        isFetchingHistory={isFetchingHistory}
                                        loading={loading}
                                        orderRatings={orderRatings}
                                        setLightboxImg={setLightboxImg}
                                        onFetchAllHistoricalOrders={fetchAllHistoricalOrders}
                                    />
                                )}

                                {/* TAB ANALITIK (sekarang termasuk Pelanggaran) */}
                                {courierMainTab === 'analitik' && (
                                    <CourierAnalitikTab
                                        courierFilterPeriod={courierFilterPeriod}
                                        setCourierFilterPeriod={setCourierFilterPeriod}
                                        courierFilterService={courierFilterService}
                                        setCourierFilterService={setCourierFilterService}
                                        courierFilterStartDate={courierFilterStartDate}
                                        setCourierFilterStartDate={setCourierFilterStartDate}
                                        courierFilterEndDate={courierFilterEndDate}
                                        setCourierFilterEndDate={setCourierFilterEndDate}
                                        courierChartPeriod={courierChartPeriod}
                                        setCourierChartPeriod={setCourierChartPeriod}
                                        courierAnalytics={courierAnalytics}
                                        courierRatingStats={courierRatingStats}
                                        user={user}
                                        courierProfile={courierProfile}
                                        courierReports={courierReports}
                                        onSubmitFeedback={handleSubmitFeedback}
                                        onOpenAttachment={(order) => { setAttachmentOrder(order); setIsAttachmentModalOpen(true); }}
                                    />
                                )}

                                {/* TAB PROFIL */}
                                {courierMainTab === 'profil' && (
                                    <CourierProfilTab
                                        user={user}
                                        courierProfile={courierProfile}
                                        onSave={saveCourierProfile}
                                        handleLogout={handleLogout}
                                    />
                                )}

                                {/* TAB CHAT KURIR */}
                                {courierMainTab === 'chat' && (
                                    <div className="absolute inset-0 bg-white md:rounded-2xl md:shadow-sm md:border md:border-gray-200 overflow-hidden md:m-4 flex flex-col h-[calc(100vh-140px)]">
                                        {chatData.activeChatId ? (
                                            <InternalChatRoom
                                                currentUser={user}
                                                chatId={chatData.activeChatId}
                                                participantName={chatData.chats.find(c => c.id === chatData.activeChatId)?.displayName}
                                                participantAvatar={chatData.chats.find(c => c.id === chatData.activeChatId)?.displayAvatar}
                                                participantSubtitle={chatData.chats.find(c => c.id === chatData.activeChatId)?.displaySubtitle}
                                                messages={chatData.messages}
                                                loading={chatData.loadingMessages}
                                                hasMoreMessages={chatData.hasMoreMessages}
                                                relevantOrders={chatData.relevantOrders}
                                                loadingOrders={chatData.loadingOrders}
                                                isChatClosed={false}
                                            isDisabledByAdmin={chatData.chats.find(c => c.id === chatData.activeChatId)?.isDisabledByAdmin}
                                                isUploading={false}
                                                onBack={() => chatData.setActiveChatId(null)}
                                                onSendMessage={chatData.handleSendMessage}
                                                onDeleteMessage={chatData.handleDeleteMessage}
                                                onUploadImage={chatData.handleUploadImage}
                                                onLoadMoreMessages={chatData.loadMoreMessages}
                                                onOpenOrderPicker={() => { }}
                                                onCloseOrderPicker={() => { }}
                                            />
                                        ) : (
                                            <InternalChatList
                                                currentUser={user}
                                                chats={chatData.chats}
                                                contacts={chatData.contacts}
                                                loading={chatData.loadingChats}
                                                loadingContacts={chatData.loadingContacts}
                                                onOpenChat={chatData.setActiveChatId}
                                                onFetchContacts={chatData.fetchContacts}
                                                onStartNewChat={chatData.handleStartNewChat}
                                                onDeleteChat={chatData.handleDeleteChat}
                                                onDeleteAllChats={chatData.handleDeleteAllChats}
                                                onMarkAsRead={chatData.handleMarkAsRead}
                                                onOpenMonitoring={() => setIsMonitoringChatOpen(true)}
                                            />
                                        )}
                                    </div>
                                )}




                            </div>{/* end main content */}
                        </div>{/* end flex layout */}
                    </div>
                )}

            </div>

            {user?.role === 'admin' && (
                <MonitoringChatModal
                    isOpen={isMonitoringChatOpen}
                    chats={chatData.cctvChats}
                    loading={chatData.loadingCctvChats}
                    hasMore={chatData.hasMoreCctvChats}
                    disablingChatId={chatData.disablingChatId}
                    onClose={() => setIsMonitoringChatOpen(false)}
                    onRefresh={handleRefreshCCTVChats}
                    onLoadMore={handleLoadMoreCCTVChats}
                    onOpenChat={(chatId) => {
                        setIsMonitoringChatOpen(false);
                        setAdminMainTab('chat');
                        chatData.setActiveChatId(chatId);
                    }}
                    onDisableChat={(chat) => chatData.handleDisableChat(chat.id)}
                />
            )}

            {/* MODAL LAMPIRAN LAPORAN */}
            <ReportAttachmentModal
                isOpen={isAttachmentModalOpen}
                onClose={() => setIsAttachmentModalOpen(false)}
                order={attachmentOrder}
            />

            {/* MODAL EDIT ONGKIR */}
            <EditOngkirModal
                editOngkirModal={editOngkirModal}
                setEditOngkirModal={setEditOngkirModal}
                onSubmit={submitEditOngkirAdmin}
            />

            {/* MODAL EDIT ORDER */}
            <EditOrderModal
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                editingOrder={editingOrder}
                editLines={editLines}
                editNote={editNote}
                onLineChange={handleEditLineChange}
                onAddLine={handleAddEditLine}
                onRemoveLine={handleRemoveEditLine}
                onNoteChange={setEditNote}
                onSubmitEdit={submitEditOrder}
                onSubmitCancel={submitCancelOrder}
            />

            {/* MODAL EDIT TITIPAN */}
            <EditTitipanModal
                isOpen={isTitipanModalOpen}
                onClose={() => setIsTitipanModalOpen(false)}
                titipanLines={titipanLines}
                onLineChange={handleTitipanLineChange}
                onAddLine={handleAddTitipanLine}
                onRemoveLine={handleRemoveTitipanLine}
                onSubmitEdit={submitEditTitipan}
            />

            {/* MODAL TAMBAH PEGAWAI (HRD) */}
            <HrModal
                isOpen={isHrModalOpen}
                onClose={() => setIsHrModalOpen(false)}
                hrForm={hrForm}
                setHrForm={setHrForm}
                onSubmit={() => submitRegisterEmployee(false)}
                isSubmitting={isSubmittingHr}
            />

            {/* MODAL INPUT MANUAL */}
            <ManualOrderModal
                isOpen={isManualModalOpen}
                onClose={() => { setIsManualModalOpen(false); setManualImages([]); }}
                manualForm={manualForm}
                setManualForm={setManualForm}
                manualImages={manualImages}
                setManualImages={setManualImages}
                isUploading={isUploadingManual}
                onSubmit={submitManualOrder}
                onCopyFormat={copyFormat}
                setLightboxData={setLightboxData}
                customersList={customersList}
                couriersList={couriersList}
                activeCourierCounts={activeCourierCounts}
                onOpen={refreshManualOrderData}
                onSearchCustomers={fetchCustomers}
                onEditCustomer={openEditCustomer}
            />

            <EditCustomerModal
                key={`${editingCustomer?.id || 'edit-customer'}-${customerEditKey}`}
                isOpen={Boolean(editingCustomer)}
                customer={editingCustomer}
                isSaving={isSavingCustomer}
                onClose={() => setEditingCustomer(null)}
                onSubmit={submitEditCustomer}
            />


            {/* MODAL LAPOR KENDALA */}
            <KendalaModal
                isOpen={isKendalaModalOpen}
                onClose={() => setIsKendalaModalOpen(false)}
                kendalaForm={kendalaForm}
                setKendalaForm={setKendalaForm}
                onSubmit={submitKendala}
            />




            {/* MODAL BUAT PIN BARU (DARI LINK RESET EMAIL) */}
            <ResetPinModal
                isOpen={isResetPasswordModalOpen}
                form={resetPinForm}
                setForm={setResetPinForm}
                onSubmit={handleSaveNewResetPin}
                isSubmitting={isSubmittingResetPin}
            />


            {/* MODAL PENGATURAN PROFIL & PIN MANDIRI UNTUK KURIR */}
            <CourierSettingsModal
                isOpen={isCourierSettingsOpen}
                onClose={() => setIsCourierSettingsOpen(false)}
                form={courierSettingsForm}
                setForm={setCourierSettingsForm}
                onSubmit={submitCourierSettings}
                isSubmitting={isSubmittingCourierSettings}
            />


            {/* LIGHTBOX UNTUK FOTO BELANJAAN MULTIPLE */}
            <ImageLightbox lightboxData={lightboxData} setLightboxData={setLightboxData} />
        </div>
    );
}

