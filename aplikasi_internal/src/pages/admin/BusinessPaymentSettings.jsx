import { useCallback, useEffect, useState } from 'react';

const emptyForm = { id: null, provider: '', account_number: '', account_holder_name: '', is_active: true };

export default function BusinessPaymentSettings({ supabase, isSuperAdmin }) {
    const [profiles, setProfiles] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [loading, setLoading] = useState(true);

    const loadProfiles = useCallback(async () => {
        setLoading(true);
        const { data, error } = await supabase.from('business_payment_profiles')
            .select('id, provider, account_number, account_holder_name, is_active, created_at, updated_at')
            .order('is_active', { ascending: false }).order('provider').limit(100);
        if (!error) setProfiles(data || []);
        setLoading(false);
    }, [supabase]);

    useEffect(() => {
        const timer = window.setTimeout(() => { loadProfiles(); }, 0);
        return () => window.clearTimeout(timer);
    }, [loadProfiles]);

    const save = async (event) => {
        event.preventDefault();
        const { data, error } = await supabase.rpc('admin_upsert_payment_profile', {
            p_id: form.id, p_provider: form.provider, p_account_number: form.account_number,
            p_account_holder_name: form.account_holder_name, p_is_active: form.is_active
        });
        if (error) return window.alert(error.message);
        setProfiles((prev) => form.id ? prev.map((item) => item.id === form.id ? data : item) : [data, ...prev]);
        setForm(emptyForm);
    };

    const remove = async (id) => {
        if (!window.confirm('Hapus profil pembayaran ini?')) return;
        const { error } = await supabase.rpc('admin_delete_payment_profile', { p_id: id });
        if (error) return window.alert(error.message);
        setProfiles((prev) => prev.filter((item) => item.id !== id));
    };

    return <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900">Profil Pembayaran Operasional</h2>
            <p className="text-xs text-gray-500 mt-1">Profil aktif akan menjadi snapshot rekening pada struk group order.</p>
        </div>
        {isSuperAdmin && <form onSubmit={save} className="bg-white rounded-2xl border border-blue-100 p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
            <input required placeholder="Provider (BCA, GoPay...)" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} className="border rounded-xl px-3 py-2 text-sm" />
            <input required placeholder="Nomor akun" value={form.account_number} onChange={(e) => setForm({ ...form, account_number: e.target.value })} className="border rounded-xl px-3 py-2 text-sm" />
            <input required placeholder="Nama pemilik" value={form.account_holder_name} onChange={(e) => setForm({ ...form, account_holder_name: e.target.value })} className="border rounded-xl px-3 py-2 text-sm" />
            <div className="flex gap-2"><button className="flex-1 bg-[#004aad] text-white rounded-xl font-bold text-sm">{form.id ? 'Simpan' : 'Tambah'}</button>{form.id && <button type="button" onClick={() => setForm(emptyForm)} className="px-3 border rounded-xl text-sm">Batal</button>}</div>
            <label className="text-xs font-bold text-gray-600 flex gap-2 items-center"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Aktif</label>
        </form>}
        <div className="grid gap-3">{loading ? <div className="text-sm text-gray-500">Memuat profil...</div> : profiles.map((profile) => <div key={profile.id} className="bg-white rounded-2xl border p-4 flex justify-between items-center"><div><p className="font-bold">{profile.provider} <span className={profile.is_active ? 'text-emerald-600' : 'text-gray-400'}>• {profile.is_active ? 'Aktif' : 'Nonaktif'}</span></p><p className="text-sm text-gray-600">{profile.account_number} a/n {profile.account_holder_name}</p></div>{isSuperAdmin && <div className="flex gap-2"><button onClick={() => setForm(profile)} className="text-xs font-bold text-blue-700">Edit</button><button onClick={() => remove(profile.id)} className="text-xs font-bold text-red-600">Hapus</button></div>}</div>)}</div>
    </div>;
}