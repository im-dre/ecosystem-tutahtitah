import { useState, useEffect } from "react";
import CustomCourierSelect from "../ui/CustomCourierSelect";
import toast from 'react-hot-toast';
import { customerPhoneMatches } from "../../utils/helpers";

/**
 * ManualOrderModal
 * Props: isOpen, onClose, manualForm, setManualForm, manualImages, setManualImages,
 *        isUploading, onSubmit, onCopyFormat, setLightboxData,
 *        customersList, couriersList, activeCourierCounts
 */
const ManualOrderModal = ({
  isOpen,
  onClose,
  manualForm,
  setManualForm,
  manualImages,
  setManualImages,
  isUploading,
  onSubmit,
  setLightboxData,
  customersList = [],
  couriersList = [],
  activeCourierCounts = {},
  onOpen,
  onSearchCustomers,
  onEditCustomer,
}) => {
  const [showCustSuggestions, setShowCustSuggestions] = useState(false);
  const [isSearchingCustomers, setIsSearchingCustomers] = useState(false);
  const [customerSearchError, setCustomerSearchError] = useState('');
  const [customerSearchInput, setCustomerSearchInput] = useState('');
  const [isGroupOrder, setIsGroupOrder] = useState(false);
  const [groupCourierIds, setGroupCourierIds] = useState([]);
  

  // Hybrid Mode
  const [hybridMode, setHybridMode] = useState("cepat"); // "cepat" | "bebas"

  // Cepat Form States
  const [belanjaItems, setBelanjaItems] = useState([""]);
  const [belanjaNote, setBelanjaNote] = useState("");
  const [bebasText, setBebasText] = useState("");

  const [ojekJemput, setOjekJemput] = useState("");
  const [ojekTujuan, setOjekTujuan] = useState("");
  const [ojekNote, setOjekNote] = useState("");
  const [ojekTitipan, setOjekTitipan] = useState("");
  const [showOjekTitipan, setShowOjekTitipan] = useState(false);

  const [kirimBarang, setKirimBarang] = useState("");
  const [kirimAmbil, setKirimAmbil] = useState("");
  const [kirimTujuan, setKirimTujuan] = useState("");
  const [kirimPenerima, setKirimPenerima] = useState("");
  const [kirimNote, setKirimNote] = useState("");
  const [kirimTitipan, setKirimTitipan] = useState("");
  const [showKirimTitipan, setShowKirimTitipan] = useState(false);

  // Initialize form state when opened
  useEffect(() => {
    if (isOpen) {
      void onOpen?.();
      setManualForm((prev) => ({ ...prev, type: "" })); // Force empty to require selection
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset local form state when the modal opens.
      setHybridMode("cepat");
      setBelanjaItems([""]); setBelanjaNote(""); setBebasText("");
      setOjekJemput(""); setOjekTujuan(""); setOjekNote(""); setOjekTitipan(""); setShowOjekTitipan(false);
      setKirimBarang(""); setKirimAmbil(""); setKirimTujuan(""); setKirimPenerima(""); setKirimNote(""); setKirimTitipan(""); setShowKirimTitipan(false);
      setIsGroupOrder(false);
      setGroupCourierIds([]);
      setCustomerSearchInput('');
    }
  }, [isOpen, onOpen, setManualForm]);

  useEffect(() => {
    if (!isOpen || !onSearchCustomers) return undefined;
    const searchTerm = String(customerSearchInput || '').trim();
    if (searchTerm.length < 2) return undefined;
    const timer = window.setTimeout(async () => {
      setIsSearchingCustomers(true);
      setCustomerSearchError('');
      try { await onSearchCustomers(searchTerm); }
      catch (error) { setCustomerSearchError(error?.message || 'Gagal mencari customer.'); }
      finally { setIsSearchingCustomers(false); }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [isOpen, customerSearchInput, onSearchCustomers]);

  // Auto-compiler dihilangkan, kompilasi dipindah ke saat submit (UX Refinement)

  if (!isOpen) return null;

  const handleClose = () => {
    onClose();
    setManualImages([]);
  };


  const handleTypeChange = (t) => setManualForm({ ...manualForm, type: t });

  const handleLocalSubmit = () => {
    if (!manualForm.type) {
      toast.error("Pilih jenis layanan terlebih dahulu!");
      return;
    }

    let payloadText = "";
    if (hybridMode === "bebas") {
      payloadText = bebasText;
    } else {
      if (manualForm.type === "Belanja") {
        const joinedBelanja = belanjaItems.filter(item => item.trim() !== "").join('\n');
        payloadText = `Format Belanja/Jastip:\nList Belanjaan Secara Spesifik:\n${joinedBelanja}\nNote:\n${belanjaNote}`;
      } else if (manualForm.type === "Antar Jemput") {
        payloadText = `Alamat Jemput: ${ojekJemput}\nAlamat Tujuan: ${ojekTujuan}\nNote/Patokan Titik Jemput: ${ojekNote}`;
        if (showOjekTitipan && ojekTitipan.trim()) payloadText += `\nTitipan:\n${ojekTitipan}`;
      } else if (manualForm.type === "Kirim Barang") {
        payloadText = `Nama/Jenis Barang: ${kirimBarang}\nAlamat Pengambilan: ${kirimAmbil}\nAlamat Tujuan: ${kirimTujuan}\nNama Penerima: ${kirimPenerima}\nNote: ${kirimNote}`;
        if (showKirimTitipan && kirimTitipan.trim()) payloadText += `\nTitipan:\n${kirimTitipan}`;
      }
    }

    if (isGroupOrder && groupCourierIds.length < 2) {
      toast.error("Pilih minimal dua kurir untuk group order!");
      return;
    }

    onSubmit(payloadText, isGroupOrder ? groupCourierIds : []);
  };

  const activeCouriers = couriersList.filter((courier) => !(courier.pin && courier.pin.startsWith("BANNED_")) && courier.is_online === true);

  const toggleGroupCourier = (courierId) => {
    setGroupCourierIds((previous) => previous.includes(courierId)
      ? previous.filter((id) => id !== courierId)
      : [...previous, courierId]);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-end justify-center sm:items-center sm:p-4 backdrop-blur-sm transition-opacity">
      <div className="bg-white w-full h-full sm:h-auto sm:max-w-3xl overflow-hidden flex flex-col sm:rounded-2xl transition-transform transform translate-y-0 sm:max-h-[92vh]">

        <div className="bg-gray-900 p-4 flex justify-between items-center shrink-0">
          <h3 className="font-medium text-white text-sm">➕ Input Order Manual</h3>
          <button type="button" onClick={handleClose} className="flex h-9 w-9 items-center justify-center rounded-lg text-xl font-medium text-white transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white/60">
            &times;
          </button>
        </div>
        
        <div className="flex-1 py-5 px-3 sm:px-6 space-y-4 overflow-y-auto w-full">
          
          {/* JENIS LAYANAN (DIPINDAH KE ATAS) */}
          <div className="bg-gray-50 border border-gray-200 p-3 rounded-xl flex gap-2 items-end">
            <div className="flex-1">
              <label className="text-[10px] font-medium text-[#004aad] uppercase mb-1 flex items-center gap-1">
                📌 Tentukan Layanan Dulu!
              </label>
              <select
                className="w-full p-2.5 bg-white border border-gray-300 rounded-lg text-xs font-medium text-gray-700 outline-none transition focus:border-[#004aad] focus:ring-2 focus:ring-blue-100"
                value={manualForm.type}
                onChange={(e) => handleTypeChange(e.target.value)}
              >
                <option value="" disabled>-- Pilih Layanan --</option>
                <option value="Belanja">🛒 Belanja/Jastip</option>
                <option value="Antar Jemput">🛵 Antar Jemput</option>
                <option value="Kirim Barang">📦 Kirim Barang</option>
              </select>
            </div>
          </div>

          {/* NAMA & WA */}
          <div className="flex flex-col gap-3 sm:flex-row sm:gap-2">
            <div className="relative w-full sm:flex-[1.2]">
              <label className="text-[10px] font-medium text-gray-600 uppercase mb-1 flex justify-between">
                <span>Nama / Cari Customer</span>
                <span className="text-blue-500 text-[9px] font-normal italic">*Nama atau No. WA</span>
              </label>
              <input
                type="text"
                placeholder="Nama atau nomor WA"
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs outline-none transition focus:border-[#004aad] focus:ring-2 focus:ring-blue-100"
                value={manualForm.name}
                onChange={(e) => {
                  setManualForm({ ...manualForm, name: e.target.value, customerId: null });
                  setCustomerSearchInput(e.target.value);
                  setShowCustSuggestions(true);
                }}
                onFocus={() => setShowCustSuggestions(true)}
                onBlur={() => setTimeout(() => setShowCustSuggestions(false), 200)}
              />
              {showCustSuggestions && customerSearchInput && (
                <div className="absolute z-10 w-full bg-white border border-gray-200 rounded-lg shadow-xl max-h-40 overflow-y-auto mt-1">
                  {isSearchingCustomers && <p className="p-3 text-xs text-gray-500">Mencari customer...</p>}
                  {customerSearchError && <p className="p-3 text-xs text-red-600">{customerSearchError}</p>}
                  {customersList
                    .filter(
                      (c) =>
                        (c.name || "").toLowerCase().includes((customerSearchInput || "").toLowerCase()) ||
                        customerPhoneMatches(c.phone, customerSearchInput)
                    )
                    .map((c) => (
                      <div
                        key={c.id}
                        className="p-3 text-xs hover:bg-blue-50 cursor-pointer border-b border-gray-100 flex flex-col"
                        onMouseDown={() => {
                          setManualForm({
                            ...manualForm,
                            name: c.name,
                            wa: c.phone,
                            address: c.address || "",
                            customerId: c.id,
                          });
                          setCustomerSearchInput(c.name || c.phone || "");
                          setShowCustSuggestions(false);
                        }}
                      >
                        <span className="font-bold text-gray-800">{c.name}</span>
                        <span className="text-blue-600 font-medium">{c.phone}</span>
                        {c.address && (
                          <span className="mt-0.5 truncate text-[10px] text-gray-500">{c.address}</span>
                        )}
                      </div>
                    ))}
                  {!isSearchingCustomers && !customerSearchError && customersList.length === 0 && (
                    <p className="p-3 text-xs text-gray-500">Customer tidak ditemukan.</p>
                  )}
                </div>
              )}
            </div>
            <div className="w-full sm:flex-[0.8]">
              <label className="text-[10px] font-medium text-gray-600 uppercase mb-1 block">No. WA</label>
              <input
                type="text"
                placeholder="08..."
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs outline-none transition focus:border-[#004aad] focus:ring-2 focus:ring-blue-100"
                value={manualForm.wa}
                onChange={(e) => {
                  setManualForm({ ...manualForm, wa: e.target.value, customerId: null });
                  setCustomerSearchInput(e.target.value);
                  setShowCustSuggestions(true);
                }}
              />
            </div>
          </div>
          {manualForm.customerId && (
            <div className="-mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2">
              <span className="text-[10px] font-medium text-blue-700">✓ Customer tersimpan di master</span>
              <button type="button" onClick={() => onEditCustomer?.()} className="text-[10px] font-medium text-[#004aad] underline">
                Edit data customer
              </button>
            </div>
          )}

          {/* DYNAMIC ADDRESS */}
          {manualForm.type === "Belanja" || !manualForm.type ? (
            <div>
              <label className="text-[10px] font-medium text-gray-600 uppercase mb-1 block">
                Alamat Pengantaran
              </label>
              <input
                type="text"
                placeholder="Alamat lengkap..."
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs outline-none transition focus:border-[#004aad] focus:ring-2 focus:ring-blue-100"
                value={manualForm.address}
                onChange={(e) => setManualForm({ ...manualForm, address: e.target.value })}
              />
            </div>
          ) : (
             <div>
                <label className="text-[10px] font-medium text-gray-600 uppercase mb-1 block">
                Alamat Customer (Opsional)
              </label>
              <input
                type="text"
                placeholder="Alamat profil lengkap..."
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#004aad]"
                value={manualForm.address}
                onChange={(e) => setManualForm({ ...manualForm, address: e.target.value })}
              />
            </div>
          )}

          {/* HYBRID FORM: DETAIL PESANAN */}
          <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg mt-2">
            <div className="flex justify-between items-center mb-3">
              <label className="text-[10px] font-medium text-gray-600 uppercase">
                Detail Pesanan
              </label>
              <div className="flex bg-white rounded-lg border border-gray-200 p-0.5 overflow-hidden">
                <button 
                  onClick={() => setHybridMode("cepat")}
                    className={`min-h-8 text-[9px] font-medium px-3 py-1 rounded-md transition focus:outline-none focus:ring-2 focus:ring-blue-100 ${hybridMode === 'cepat' ? 'bg-[#004aad] text-white' : 'text-gray-500 hover:bg-gray-100'}`}
                >
                  ⚡ Form Cepat
                </button>
                <button 
                  onClick={() => setHybridMode("bebas")}
                    className={`min-h-8 text-[9px] font-medium px-3 py-1 rounded-md transition focus:outline-none focus:ring-2 focus:ring-blue-100 ${hybridMode === 'bebas' ? 'bg-[#004aad] text-white' : 'text-gray-500 hover:bg-gray-100'}`}
                >
                  📝 Text Bebas
                </button>
              </div>
            </div>

            {hybridMode === "bebas" ? (
              <textarea
                rows="6"
                className="w-full p-3 bg-white border border-gray-200 rounded-lg text-xs font-mono outline-none transition focus:border-[#004aad] focus:ring-2 focus:ring-blue-100"
                value={bebasText}
                onChange={(e) => setBebasText(e.target.value)}
                placeholder="Ketik pesanan di sini secara bebas..."
              />
            ) : (
              <div className="space-y-2">
                {!manualForm.type && (
                   <p className="text-xs text-gray-500 text-center py-4">Pilih layanan untuk mengisi detail pesanan.</p>
                )}
                
                {manualForm.type === "Belanja" && (
                  <div className="space-y-2">
                    {belanjaItems.map((item, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input 
                           type="text" 
                           placeholder={`Barang ke-${idx + 1} (Misal: Nasi Goreng 1)`}
                           className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" 
                           value={item} 
                           onChange={(e) => {
                             const newItems = [...belanjaItems];
                             newItems[idx] = e.target.value;
                             setBelanjaItems(newItems);
                           }} 
                        />
                        {belanjaItems.length > 1 && (
                          <button onClick={() => setBelanjaItems(belanjaItems.filter((_, i) => i !== idx))} className="bg-red-50 text-red-500 hover:bg-red-100 px-3 rounded-md font-bold transition flex items-center justify-center shrink-0">
                            &times;
                          </button>
                        )}
                      </div>
                    ))}
                    <button onClick={() => setBelanjaItems([...belanjaItems, ""])} className="w-full mt-1 bg-blue-50 text-blue-600 hover:bg-blue-100 text-[10px] font-bold py-1.5 rounded-md border border-blue-200 transition">
                      + Tambah Barang
                    </button>
                    <input type="text" placeholder="Catatan (Opsional)" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad] mt-2" value={belanjaNote} onChange={(e) => setBelanjaNote(e.target.value)} />
                  </div>
                )}

                {manualForm.type === "Antar Jemput" && (
                  <>
                    <input type="text" placeholder="📍 Alamat Jemput" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" value={ojekJemput} onChange={(e) => setOjekJemput(e.target.value)} />
                    <input type="text" placeholder="🏁 Alamat Tujuan" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" value={ojekTujuan} onChange={(e) => setOjekTujuan(e.target.value)} />
                    <input type="text" placeholder="📝 Patokan / Catatan" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" value={ojekNote} onChange={(e) => setOjekNote(e.target.value)} />
                    
                    {!showOjekTitipan ? (
                      <button onClick={() => setShowOjekTitipan(true)} className="w-full mt-1 bg-indigo-50 text-indigo-700 text-[10px] font-bold py-1.5 rounded border border-indigo-200 hover:bg-indigo-100 transition">
                        + Tambah Titipan Belanja / Barang
                      </button>
                    ) : (
                      <div className="mt-2 bg-indigo-50 p-2 rounded border border-indigo-200 relative">
                        <button onClick={() => {setShowOjekTitipan(false); setOjekTitipan("");}} className="absolute top-1 right-2 text-indigo-400 hover:text-indigo-700 font-bold">&times;</button>
                        <label className="text-[9px] font-bold text-indigo-800 mb-1 block">Barang Titipan (Pisahkan dg Enter)</label>
                        <textarea rows="2" className="w-full p-2 bg-white border border-indigo-100 rounded text-xs outline-none focus:border-indigo-400" value={ojekTitipan} onChange={(e) => setOjekTitipan(e.target.value)} placeholder="Misal: Nasi Padang 2 bungkus" />
                      </div>
                    )}
                  </>
                )}

                {manualForm.type === "Kirim Barang" && (
                  <>
                    <input type="text" placeholder="📦 Nama/Jenis Barang" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" value={kirimBarang} onChange={(e) => setKirimBarang(e.target.value)} />
                    <input type="text" placeholder="📍 Alamat Pengambilan" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" value={kirimAmbil} onChange={(e) => setKirimAmbil(e.target.value)} />
                    <input type="text" placeholder="🏁 Alamat Tujuan" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" value={kirimTujuan} onChange={(e) => setKirimTujuan(e.target.value)} />
                    <input type="text" placeholder="👤 Nama Penerima" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" value={kirimPenerima} onChange={(e) => setKirimPenerima(e.target.value)} />
                    <input type="text" placeholder="📝 Catatan Tambahan" className="w-full p-2 bg-white border border-gray-200 rounded-md text-xs outline-none focus:border-[#004aad]" value={kirimNote} onChange={(e) => setKirimNote(e.target.value)} />
                    
                    {!showKirimTitipan ? (
                      <button onClick={() => setShowKirimTitipan(true)} className="w-full mt-1 bg-indigo-50 text-indigo-700 text-[10px] font-bold py-1.5 rounded border border-indigo-200 hover:bg-indigo-100 transition">
                        + Tambah Titipan Belanja / Barang
                      </button>
                    ) : (
                      <div className="mt-2 bg-indigo-50 p-2 rounded border border-indigo-200 relative">
                        <button onClick={() => {setShowKirimTitipan(false); setKirimTitipan("");}} className="absolute top-1 right-2 text-indigo-400 hover:text-indigo-700 font-bold">&times;</button>
                        <label className="text-[9px] font-bold text-indigo-800 mb-1 block">Barang Titipan (Pisahkan dg Enter)</label>
                        <textarea rows="2" className="w-full p-2 bg-white border border-indigo-100 rounded text-xs outline-none focus:border-indigo-400" value={kirimTitipan} onChange={(e) => setKirimTitipan(e.target.value)} placeholder="Misal: Beliin rokok sekalian" />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* UPLOAD FOTO */}
          <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg mt-2">
            <label className="text-[10px] font-medium text-[#004aad] uppercase mb-2 flex items-center gap-1">
              📸 Lampirkan Foto (Opsional)
            </label>
            <input
              id="manual-order-images"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  const newFiles = Array.from(e.target.files);
                  setManualImages((prev) => [...prev, ...newFiles]);
                  e.target.value = "";
                }
              }}
              className="sr-only"
            />
            <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-gray-300 bg-white px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] text-gray-600">
                  {manualImages.length > 0
                    ? `${manualImages.length} foto dipilih`
                    : "Belum ada foto dipilih"}
                </p>
                <p className="text-[9px] text-gray-400">Format JPG, PNG, atau WEBP</p>
              </div>
              <label
                htmlFor="manual-order-images"
                className="shrink-0 cursor-pointer rounded-lg bg-[#004aad] px-3 py-2 text-[10px] font-medium text-white transition hover:bg-[#003b8a]"
              >
                Pilih foto
              </label>
            </div>
            {manualImages.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {manualImages.map((file, idx) => (
                  <div
                    key={idx}
                      className="bg-white border border-blue-200 text-[#004aad] text-[10px] font-medium pl-2 pr-1 py-1 rounded flex items-center gap-2"
                  >
                    <span
                      className="cursor-pointer hover:text-blue-700 hover:underline flex items-center gap-1"
                      onClick={() =>
                        setLightboxData({ urls: [URL.createObjectURL(file)], index: 0 })
                      }
                    >
                      🖼️ {file.name.substring(0, 12)}{file.name.length > 12 ? "..." : ""}
                    </span>
                    <button
                      onClick={() => {
                        const newImages = [...manualImages];
                        newImages.splice(idx, 1);
                        setManualImages(newImages);
                      }}
                      className="text-red-500 hover:text-white hover:bg-red-500 bg-red-50 rounded-full w-5 h-5 flex items-center justify-center transition focus:outline-none shrink-0"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ONGKIR & KURIR */}
          <div className="pt-2 border-t border-gray-100 mt-2 space-y-3">
            <label className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isGroupOrder}
                onChange={(event) => {
                  setIsGroupOrder(event.target.checked);
                  if (event.target.checked) setManualForm({ ...manualForm, courier: "" });
                  else setGroupCourierIds([]);
                }}
                className="h-4 w-4 accent-[#004aad]"
              />
              <span className="text-xs font-medium text-gray-700">Buat sebagai group order</span>
              <span className="text-[9px] text-gray-500">(minimal 2 kurir)</span>
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:gap-2">
            <div className="w-full sm:flex-1">
              <label className="text-[10px] font-medium text-gray-600 uppercase mb-1 block">Ongkir {isGroupOrder ? "Total Group" : "(Opsional)"}</label>
              <input
                type="number"
                placeholder="Rp"
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs outline-none focus:border-[#004aad]"
                value={manualForm.fee}
                onChange={(e) => setManualForm({ ...manualForm, fee: e.target.value })}
              />
            </div>
            {!isGroupOrder && <div className="w-full sm:flex-[1.5]">
              <label className="text-[10px] font-medium text-gray-600 uppercase mb-1 block">
                Tugaskan Kurir (Langsung)
              </label>
              <CustomCourierSelect
                value={manualForm.courier}
                onChange={(val) => setManualForm({ ...manualForm, courier: val })}
                placeholder="-- Masuk ke Order Pending --"
                couriersList={couriersList}
                activeCourierCounts={activeCourierCounts}
              />
            </div>
            }
            </div>
            {isGroupOrder && (
               <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                <p className="text-[10px] font-medium uppercase text-gray-700 mb-2">Pilih Kurir Group ({groupCourierIds.length} dipilih)</p>
                {activeCouriers.length === 0 ? (
                  <p className="text-xs text-gray-500">Tidak ada kurir aktif yang tersedia.</p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {activeCouriers.map((courier) => {
                      const isSelected = groupCourierIds.includes(courier.id);
                      return <label key={courier.id} className="flex items-center justify-between gap-2 rounded-md bg-white px-2.5 py-2 text-xs cursor-pointer border border-transparent hover:border-indigo-200">
                        <span className="flex items-center gap-2 min-w-0">
                          <input type="checkbox" checked={isSelected} onChange={() => toggleGroupCourier(courier.id)} className="h-3.5 w-3.5 accent-[#004aad]" />
                          <span className="truncate font-medium text-gray-700">{courier.full_name}</span>
                        </span>
                        {(activeCourierCounts[courier.id] || 0) > 0 && <span className="text-[9px] text-emerald-700">{activeCourierCounts[courier.id]} aktif</span>}
                      </label>;
                    })}
                  </div>
                )}
                <p className="mt-2 text-[9px] text-gray-500">Ongkir total akan dibagi otomatis oleh sistem ke setiap kurir.</p>
              </div>
            )}
          </div>

          <button
            onClick={handleLocalSubmit}
            disabled={isUploading}
             className="w-full mt-4 min-h-11 bg-[#004aad] hover:bg-[#003b8a] text-white font-medium py-3 rounded-xl text-xs transition focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isUploading ? "Mengupload & Menyimpan..." : "Simpan ke Sistem"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ManualOrderModal;
