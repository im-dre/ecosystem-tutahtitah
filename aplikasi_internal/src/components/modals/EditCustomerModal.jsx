import { useState } from "react";

export default function EditCustomerModal({ isOpen, customer, isSaving, onClose, onSubmit }) {
  const [draft, setDraft] = useState(null);

  if (!isOpen || !customer) return null;
  const form = draft || { name: customer.name || "", phone: customer.phone || "", address: customer.address || "" };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#004aad] p-4">
          <h3 className="text-sm font-bold text-white">✏️ Edit Data Customer</h3>
          <button type="button" onClick={onClose} className="text-xl font-bold text-white" disabled={isSaving}>
            &times;
          </button>
        </div>
        <form
          className="space-y-4 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(form);
          }}
        >
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-gray-600">Nama Customer</label>
            <input
              required
              value={form.name}
              onChange={(event) => setDraft((prev) => ({ ...(prev || form), name: event.target.value }))}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-xs outline-none focus:border-[#004aad]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-gray-600">No. WhatsApp</label>
            <input
              required
              type="tel"
              value={form.phone}
              onChange={(event) => setDraft((prev) => ({ ...(prev || form), phone: event.target.value }))}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-xs outline-none focus:border-[#004aad]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-gray-600">Alamat Customer</label>
            <textarea
              rows="2"
              value={form.address}
              onChange={(event) => setDraft((prev) => ({ ...(prev || form), address: event.target.value }))}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-xs outline-none focus:border-[#004aad]"
            />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={isSaving} className="flex-1 rounded-xl border border-gray-200 py-3 text-xs font-bold text-gray-600">
              Batal
            </button>
            <button type="submit" disabled={isSaving} className="flex-[1.5] rounded-xl bg-[#004aad] py-3 text-xs font-bold text-white disabled:opacity-50">
              {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}